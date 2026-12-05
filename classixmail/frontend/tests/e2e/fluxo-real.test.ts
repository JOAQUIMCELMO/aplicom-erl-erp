import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import {
  fecharBanco, withTenant,
} from '../../../../classixmail/backend/src/db/client.js';
import { registrarMensagem } from '../../../../classixmail/backend/src/domain/arquivador.js';
import { app as classixmailApp } from '../../../../classixmail/backend/src/server/app.js';
import { resetClassixmailDb } from '../../../../classixmail/backend/tests/helpers/db.js';
import { criarClienteClassixmail } from '../../src/api/classixmail.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';

const CORE_URL = 'http://127.0.0.1:55439';
const CLASSIXMAIL_URL = 'http://127.0.0.1:55440';

let s: Awaited<ReturnType<typeof seedFase1>>;

const RAW = Buffer.from([
  'From: "Fornecedor E2E" <vendas@e2e-fornecedor.com>',
  'To: arquivo@empresa-a.com',
  'Subject: Pedido E2E',
  'Message-ID: <pedido-e2e@e2e-fornecedor.com>',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Segue o pedido em anexo.',
  '',
].join('\r\n'), 'utf8');

const ANEXO = Buffer.from('conteúdo do anexo E2E', 'utf8');

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  await coreApp.listen({ host: '127.0.0.1', port: 55_439 });
  await resetClassixmailDb();
  await classixmailApp.listen({ host: '127.0.0.1', port: 55_440 });
}, 180_000);

afterAll(async () => {
  await classixmailApp.close();
  await fecharBanco();
  await coreApp.close();
  await adminDb.$client.end();
}, 120_000);

describe('frontend sobre Core e CLASSIXMAIL reais', () => {
  it('arquiva cópia fiel e classifica somente com o token da pessoa', async () => {
    const saude = await fetch(`${CLASSIXMAIL_URL}/health`);
    expect(saude.status).toBe(200);

    const coreAuth = criarCoreAuth(CORE_URL);
    const login = await coreAuth.entrar(
      s.userEmail, s.userPassword, s.empresaA.id,
    );
    expect(login.mfaRequerido).toBe(true);
    expect(login.token).toBeTruthy();

    const token = await coreAuth.verificarMfa(
      login.token, gerarCodigoTotp(s.mfaSecret),
    );
    expect(token).not.toBe(login.token);

    const cliente = criarClienteClassixmail(CLASSIXMAIL_URL, token);
    const sufixo = Date.now();

    const conta = await cliente.criarConta({
      provider: 'imap',
      providerDisplayName: 'Conta E2E',
      externalAccountRef: `caixa-${sufixo}@exemplo.com`,
      imapHost: 'imap.exemplo.com',
      imapPort: 993,
      imapSecure: true,
      imapUsername: `caixa-${sufixo}@exemplo.com`,
      mailbox: 'INBOX',
      password: 'senha-e2e',
    });
    expect(conta.id).toBeTruthy();
    expect(conta.ownerUserId).toBeTruthy();
    expect((await cliente.listarContas()).some((c) => c.id === conta.id)).toBe(true);

    const classificacao = await cliente.criarClassificacao({
      tipo: 'fabrica',
      nomeCurto: 'E2E',
      nomeExibicao: 'Fornecedor E2E',
      regras: { dominios: ['e2e-fornecedor.com'] },
    });
    expect(classificacao.id).toBeTruthy();
    expect((await cliente.listarClassificacoes()).some(
      (item) => item.nomeCurto === 'Diversos',
    )).toBe(true);

    const arquivada = await withTenant(s.empresaA.id, (tx) => registrarMensagem(
      tx,
      s.empresaA.id,
      conta.id,
      {
        externalMessageId: `pedido-e2e-${sufixo}@e2e-fornecedor.com`,
        raw: RAW,
        subject: 'Pedido E2E',
        fromAddress: 'vendas@e2e-fornecedor.com',
        fromName: 'Fornecedor E2E',
        toAddresses: ['arquivo@empresa-a.com'],
        sentAt: new Date('2026-12-01T10:00:00.000Z'),
        receivedAt: new Date('2026-12-01T10:00:01.000Z'),
        bodyText: 'Segue o pedido em anexo.',
        headers: { 'message-id': `<pedido-e2e-${sufixo}@e2e-fornecedor.com>` },
        anexos: [{
          filename: 'pedido.txt',
          contentType: 'text/plain',
          content: ANEXO,
        }],
      },
    ));
    expect(arquivada.criada).toBe(true);

    const lista = await cliente.listarMensagens({ etiqueta: 'E2E' });
    expect(lista).toHaveLength(1);
    expect(lista[0].mensagem.subject).toBe('Pedido E2E');
    expect(lista[0].mensagem.providerDisplayName).toBe('Conta E2E');
    expect(lista[0].anotacao?.etiqueta).toBe('E2E');
    expect(lista[0].anotacao?.etiquetaManual).toBe(false);

    const detalhe = await cliente.buscarMensagem(arquivada.mensagem.id);
    expect(detalhe.mensagem.id).toBe(arquivada.mensagem.id);
    expect(detalhe.mensagem.bodyText).toContain('pedido em anexo');

    const cru = await cliente.obterMensagemCrua(arquivada.mensagem.id);
    expect(await cru.text()).toBe(RAW.toString('utf8'));

    const anexos = await cliente.listarAnexos(arquivada.mensagem.id);
    expect(anexos).toHaveLength(1);
    expect(anexos[0].filename).toBe('pedido.txt');
    expect(await cliente.obterAnexo(
      arquivada.mensagem.id, anexos[0].id,
    ).then((blob) => blob.text())).toBe(ANEXO.toString('utf8'));

    const ajuste = await cliente.anotarMensagem(arquivada.mensagem.id, {
      etiqueta: 'Fornecedor E2E',
    });
    expect(ajuste).toEqual(expect.objectContaining({
      etiqueta: 'Fornecedor E2E', etiquetaManual: true,
    }));
    const manuais = await cliente.listarMensagens({ etiqueta: 'Fornecedor E2E' });
    expect(manuais).toHaveLength(1);

    const sync = await fetch(
      `${CLASSIXMAIL_URL}/api/v1/classixmail/email-accounts/${conta.id}/sync`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: '{}',
      },
    );
    expect(sync.status).toBe(403);
    expect((await sync.json() as {
      error: { code: string; details: { capability: string } };
    }).error.code).toBe('CAPABILITY_NOT_PUBLISHED');

    await coreAuth.sair(token);
    // D5 é aplicado pelo Core: o token revogado não autoriza nova sessão.
    // O CLASSIXMAIL valida o JWT pelo JWKS público e não consulta revogação
    // a cada leitura; por isso a prova negativa é feita no próprio Core.
    const depoisDoLogout = await fetch(`${CORE_URL}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(depoisDoLogout.status).toBe(401);
  }, 120_000);
});
