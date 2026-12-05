import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uuidv7 } from 'uuidv7';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import {
  adminDb, resetDb,
} from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { emitirToken } from '../../../../aplicom-core/src/modules/auth/token.service.js';
import { executions } from '../../../../aplicom-core/src/db/schema.js';
import {
  iniciarImapFalso, type FakeImapServer,
} from '../../../../aplicom-core/tests/helpers/fake-imap.js';
import { limparCacheToken } from '../../src/core/client.js';
import { fecharBanco, withTenant } from '../../src/db/client.js';
import { archivedMessages, attachments, emailAccounts } from '../../src/db/schema.js';
import { registrarMensagem } from '../../src/domain/arquivador.js';
import { app as classixmailApp } from '../../src/server/app.js';
import {
  criarCatalogoInboxSync, habilitarInboxSync, type CatalogoInboxSync,
} from '../helpers/core-catalog.js';
import { resetClassixmailDb } from '../helpers/db.js';

let s: Awaited<ReturnType<typeof seedFase1>>;
let tokenA: string;
let tokenViewer: string;
let tokenOutro: string;
let tokenB: string;
let catalogo: CatalogoInboxSync;
let imap: FakeImapServer;

const PREFIXO = '/api/v1/classixmail';

const RAW = Buffer.from([
  'From: "Compras SP" <compras@sp.com.br>',
  'To: arquivo@empresa-a.com',
  'Subject: Pedido 123',
  'Message-ID: <pedido-123@sp.com.br>',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Segue o pedido em anexo.',
  '',
].join('\r\n'), 'utf8');

const RAW_IMAP_1 = Buffer.from([
  'From: "IMAP Um" <um@imap.test>',
  'To: caixa@empresa-a.com',
  'Subject: Primeira mensagem',
  'Date: Mon, 01 Dec 2026 10:00:00 +0000',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Corpo da primeira.',
  '',
].join('\r\n'), 'utf8');

const RAW_IMAP_2 = Buffer.from([
  'From: "IMAP Dois" <dois@imap.test>',
  'To: caixa@empresa-a.com',
  'Subject: Segunda mensagem',
  'Date: Mon, 01 Dec 2026 11:00:00 +0000',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Corpo da segunda.',
  '',
].join('\r\n'), 'utf8');

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

function mensagemDeErro(erro: unknown): string {
  const partes: string[] = [];
  let atual: unknown = erro;
  for (let passo = 0; passo < 5 && atual; passo += 1) {
    if (atual instanceof Error) {
      partes.push(atual.message);
      atual = (atual as Error & { cause?: unknown }).cause;
    } else {
      partes.push(String(atual));
      break;
    }
  }
  return partes.join(' | ');
}

async function esperarBloqueioImutavel(execucao: Promise<unknown>): Promise<void> {
  let erro: unknown;
  try {
    await execucao;
  } catch (capturado) {
    erro = capturado;
  }
  expect(erro).toBeDefined();
  expect(mensagemDeErro(erro)).toContain('append-only');
}

interface ContaCriada {
  id: string;
  ownerUserId: string;
  provider: string;
}

async function criarConta(
  prefix: string,
  provider = 'imap',
  token = tokenA,
  imapConfig: { host?: string; port?: number; secure?: boolean } = {},
): Promise<ContaCriada> {
  const resposta = await classixmailApp.inject({
    method: 'POST',
    url: `${PREFIXO}/email-accounts`,
    headers: auth(token),
    payload: {
      provider,
      providerDisplayName: provider === 'imap' ? 'IMAP' : provider,
      externalAccountRef: `${prefix}@${provider}.test`,
      imapHost: imapConfig.host ?? 'imap.invalid.test',
      imapPort: imapConfig.port ?? 993,
      imapSecure: imapConfig.secure ?? true,
      imapUsername: `${prefix}@${provider}.test`,
      mailbox: 'INBOX',
      password: `senha-${prefix}`,
    },
  });
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as ContaCriada;
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  tokenA = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_CLASSIXMAIL',
    tenantId: s.empresaA.id,
    scope: 'full',
  });
  tokenViewer = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_CLASSIXMAIL',
    tenantId: s.empresaA.id,
    scope: 'full',
  });
  tokenOutro = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_CLASSIXMAIL',
    tenantId: s.empresaA.id,
    scope: 'full',
  });
  tokenB = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_CLASSIXMAIL',
    tenantId: s.empresaB.id,
    scope: 'full',
  });

  await coreApp.listen({ host: '127.0.0.1', port: 55_437 });
  await resetClassixmailDb();
  limparCacheToken();

  catalogo = await criarCatalogoInboxSync({
    appId: s.classixmail.id,
  });
  imap = await iniciarImapFalso({
    messages: [
      { uid: 1, raw: RAW_IMAP_1 },
      { uid: 2, raw: RAW_IMAP_2 },
    ],
    senha: 'senha-caixa-real',
  });
});

afterAll(async () => {
  await imap?.fechar();
  await classixmailApp.close();
  await coreApp.close();
  await fecharBanco();
  await adminDb.$client.end();
});

describe('CLASSIXMAIL — arquivador multi-conta', () => {
  it('expõe health sem token e não expõe mais as rotas de campanha', async () => {
    const health = await classixmailApp.inject({
      method: 'GET', url: '/health',
    });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'APLICOM_CLASSIXMAIL' });

    const semToken = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/email-accounts`,
    });
    expect(semToken.statusCode).toBe(401);
    expect(semToken.json().error.code).toBe('UNAUTHORIZED');

    for (const [method, rota] of [
      ['POST', 'mailboxes'],
      ['GET', 'mailboxes'],
      ['GET', 'domains'],
      ['GET', 'templates'],
      ['GET', 'campaigns'],
      ['GET', 'recipients'],
      ['POST', 'campaigns'],
    ] as const) {
      const resposta = await classixmailApp.inject({
        method,
        url: `${PREFIXO}/${rota}`,
        headers: auth(tokenA),
      });
      expect(resposta.statusCode).toBe(404);
    }
  });

  it('com capacidade draft, o Core nega a sincronização e nada é gravado', async () => {
    const conta = await criarConta('sync-draft');
    const antes = await adminDb.select().from(executions);

    const semToken = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/email-accounts/${conta.id}/sync`,
      payload: {},
    });
    expect(semToken.statusCode).toBe(401);
    expect(semToken.json().error.code).toBe('UNAUTHORIZED');

    const comToken = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/email-accounts/${conta.id}/sync`,
      headers: auth(tokenA),
      payload: {},
    });
    expect(comToken.statusCode, JSON.stringify(comToken.json())).toBe(403);
    expect(comToken.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');

    const depois = await adminDb.select().from(executions);
    expect(depois).toHaveLength(antes.length);

    const mensagens = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/messages`, headers: auth(tokenA),
    });
    expect(mensagens.json()).toEqual([]);
  });

  it('publica a fixture no banco de teste e sincroniza a caixa real', async () => {
    // Ato explícito de teste: a ERL continua sendo quem publica em produção.
    await habilitarInboxSync({
      catalogo,
      tenantId: s.empresaA.id,
      appId: s.classixmail.id,
    });

    const conta = await criarConta('caixa-real', 'imap', tokenA, {
      host: '127.0.0.1',
      port: imap.port,
      secure: false,
    });
    expect(conta.ownerUserId).toBeDefined();
    const [registroConta] = await withTenant(s.empresaA.id, (tx) => tx
      .select({ secretRef: emailAccounts.secretRef })
      .from(emailAccounts)
      .where(eq(emailAccounts.id, conta.id)));
    expect(registroConta.secretRef.startsWith(`v2:${s.empresaA.id}:`)).toBe(true);

    const sync = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/email-accounts/${conta.id}/sync`,
      headers: auth(tokenA),
      payload: {},
    });
    expect(sync.statusCode).toBe(200);
    expect(sync.json()).toEqual(expect.objectContaining({
      fetched: 2,
      created: 2,
      hasMore: false,
      lastUid: 2,
    }));

    const lista = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/messages?accountId=${conta.id}`,
      headers: auth(tokenA),
    });
    expect(lista.statusCode).toBe(200);
    expect(lista.json()).toHaveLength(2);
    const assuntos = lista.json().map(
      (item: { mensagem: { subject: string } }) => item.mensagem.subject,
    );
    expect(assuntos).toEqual(expect.arrayContaining([
      'Primeira mensagem', 'Segunda mensagem',
    ]));

    const primeira = lista.json().find(
      (item: { mensagem: { subject: string } }) =>
        item.mensagem.subject === 'Primeira mensagem',
    );
    const cru = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages/${primeira.mensagem.id}/raw`,
      headers: auth(tokenA),
    });
    expect(cru.statusCode).toBe(200);
    expect(Buffer.from(cru.rawPayload).equals(RAW_IMAP_1)).toBe(true);

    // Cursor: repetir não duplica nem relê o que já está no acervo.
    const repetido = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/email-accounts/${conta.id}/sync`,
      headers: auth(tokenA),
      payload: {},
    });
    expect(repetido.statusCode).toBe(200);
    expect(repetido.json()).toEqual(expect.objectContaining({
      fetched: 0, created: 0, hasMore: false, lastUid: 2,
    }));

    // Dono autoriza leitor; leitor lê e classifica, mas nunca copia.
    const autorizado = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/email-accounts/${conta.id}/viewers`,
      headers: auth(tokenA),
      payload: {
        userId: JSON.parse(
          Buffer.from(tokenViewer.split('.')[1]!, 'base64url').toString('utf8'),
        ).sub.split(':').slice(1).join(':'),
      },
    });
    expect(autorizado.statusCode).toBe(201);

    const contasViewer = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/email-accounts`, headers: auth(tokenViewer),
    });
    expect(contasViewer.statusCode).toBe(200);
    expect(contasViewer.json().map((item: { id: string }) => item.id))
      .toContain(conta.id);

    const mensagensViewer = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/messages?accountId=${conta.id}`,
      headers: auth(tokenViewer),
    });
    expect(mensagensViewer.statusCode).toBe(200);
    expect(mensagensViewer.json()).toHaveLength(2);

    const anotacao = await classixmailApp.inject({
      method: 'PATCH',
      url: `${PREFIXO}/messages/${primeira.mensagem.id}/annotation`,
      headers: auth(tokenViewer),
      payload: { etiqueta: 'Fornecedor' },
    });
    expect(anotacao.statusCode).toBe(200);
    expect(anotacao.json().etiqueta).toBe('Fornecedor');

    const syncViewer = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/email-accounts/${conta.id}/sync`,
      headers: auth(tokenViewer),
      payload: {},
    });
    expect(syncViewer.statusCode).toBe(403);
    expect(syncViewer.json().error.code).toBe('NOT_ENTITLED');

    const viewerAutorizaOutro = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/email-accounts/${conta.id}/viewers`,
      headers: auth(tokenViewer),
      payload: { userId: uuidv7() },
    });
    expect(viewerAutorizaOutro.statusCode).toBe(403);
    expect(viewerAutorizaOutro.json().error.code).toBe('NOT_ENTITLED');

    const outro = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/messages`, headers: auth(tokenOutro),
    });
    expect(outro.statusCode).toBe(200);
    expect(outro.json()).toEqual([]);

    const outroDetalhe = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages/${primeira.mensagem.id}`,
      headers: auth(tokenOutro),
    });
    expect(outroDetalhe.statusCode).toBe(404);

    const viewers = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/email-accounts/${conta.id}/viewers`,
      headers: auth(tokenA),
    });
    expect(viewers.statusCode).toBe(200);
    expect(viewers.json()).toHaveLength(1);

    const revogado = await classixmailApp.inject({
      method: 'DELETE',
      url: `${PREFIXO}/email-accounts/${conta.id}/viewers/${viewers.json()[0].userId}`,
      headers: auth(tokenA),
    });
    expect(revogado.statusCode).toBe(200);

    const mensagensAposRevogar = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/messages?accountId=${conta.id}`,
      headers: auth(tokenViewer),
    });
    expect(mensagensAposRevogar.json()).toEqual([]);
  });

  it('cadastra conta, etiqueta por regra e arquiva cópia fiel com anexo', async () => {
    const conta = await criarConta('arquivo-a', 'yahoo');

    const etiqueta = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/classifications`,
      headers: auth(tokenA),
      payload: {
        tipo: 'fabrica',
        nomeCurto: 'SP',
        nomeExibicao: 'Fábrica São Paulo',
        regras: { dominios: ['sp.com.br'], palavras: ['pedido'] },
      },
    });
    expect(etiqueta.statusCode).toBe(201);
    expect(etiqueta.json().nomeCurto).toBe('SP');

    const anexo = Buffer.from('conteudo-do-anexo', 'utf8');
    const arquivada = await withTenant(s.empresaA.id, (tx) => registrarMensagem(
      tx,
      s.empresaA.id,
      conta.id,
      {
        externalMessageId: 'pedido-123@sp.com.br',
        raw: RAW,
        subject: 'Pedido 123',
        fromAddress: 'compras@sp.com.br',
        fromName: 'Compras SP',
        toAddresses: ['arquivo@empresa-a.com'],
        sentAt: new Date('2026-12-01T10:00:00.000Z'),
        receivedAt: new Date('2026-12-01T10:00:01.000Z'),
        bodyText: 'Segue o pedido em anexo.',
        headers: { 'message-id': '<pedido-123@sp.com.br>' },
        anexos: [{
          filename: 'pedido.pdf',
          contentType: 'application/pdf',
          content: anexo,
        }],
      },
    ));
    expect(arquivada.criada).toBe(true);

    const lista = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages?etiqueta=SP&provider=yahoo`,
      headers: auth(tokenA),
    });
    expect(lista.statusCode).toBe(200);
    expect(lista.json()).toHaveLength(1);
    expect(lista.json()[0].mensagem).toEqual(expect.objectContaining({
      id: arquivada.mensagem.id,
      provider: 'yahoo',
      providerDisplayName: 'yahoo',
      subject: 'Pedido 123',
      rawSha256: createHash('sha256').update(RAW).digest('hex'),
      hasAttachments: true,
      attachmentCount: 1,
    }));
    expect(lista.json()[0].mensagem.rawMessage).toBeUndefined();
    expect(lista.json()[0].anotacao.etiqueta).toBe('SP');
    expect(lista.json()[0].anotacao.etiquetaManual).toBe(false);

    const detalhe = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages/${arquivada.mensagem.id}`,
      headers: auth(tokenA),
    });
    expect(detalhe.statusCode).toBe(200);
    expect(detalhe.json().mensagem.rawMessage).toBeUndefined();

    const cru = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages/${arquivada.mensagem.id}/raw`,
      headers: auth(tokenA),
    });
    expect(cru.statusCode).toBe(200);
    expect(cru.headers['content-type']).toContain('message/rfc822');
    expect(Buffer.from(cru.rawPayload).equals(RAW)).toBe(true);

    const anexos = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages/${arquivada.mensagem.id}/attachments`,
      headers: auth(tokenA),
    });
    expect(anexos.statusCode).toBe(200);
    expect(anexos.json()).toHaveLength(1);
    expect(anexos.json()[0]).toEqual(expect.objectContaining({
      filename: 'pedido.pdf',
      contentType: 'application/pdf',
      sizeBytes: anexo.length,
      sha256: createHash('sha256').update(anexo).digest('hex'),
    }));

    const download = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages/${arquivada.mensagem.id}/attachments/${anexos.json()[0].id}`,
      headers: auth(tokenA),
    });
    expect(download.statusCode).toBe(200);
    expect(download.headers['content-type']).toContain('application/pdf');
    expect(Buffer.from(download.rawPayload).equals(anexo)).toBe(true);

    const repetida = await withTenant(s.empresaA.id, (tx) => registrarMensagem(
      tx,
      s.empresaA.id,
      conta.id,
      { externalMessageId: 'pedido-123@sp.com.br', raw: RAW },
    ));
    expect(repetida.criada).toBe(false);
    expect(repetida.mensagem.id).toBe(arquivada.mensagem.id);
  });

  it('permite ajustar a etiqueta sem alterar a mensagem original', async () => {
    const conta = await criarConta('edicao');
    const arquivada = await withTenant(s.empresaA.id, (tx) => registrarMensagem(
      tx,
      s.empresaA.id,
      conta.id,
      {
        externalMessageId: 'sem-regra@exemplo.com',
        raw: Buffer.from('From: outro@exemplo.com\r\nSubject: Sem regra\r\n\r\nOlá'),
        subject: 'Sem regra',
        fromAddress: 'outro@exemplo.com',
        bodyText: 'Olá',
      },
    ));
    expect(arquivada.anotacao?.etiqueta).toBe('Diversos');

    const ajuste = await classixmailApp.inject({
      method: 'PATCH',
      url: `${PREFIXO}/messages/${arquivada.mensagem.id}/annotation`,
      headers: auth(tokenA),
      payload: { etiqueta: 'Fornecedor X' },
    });
    expect(ajuste.statusCode).toBe(200);
    expect(ajuste.json()).toEqual(expect.objectContaining({
      etiqueta: 'Fornecedor X',
      etiquetaManual: true,
      classificationId: null,
    }));

    const cru = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages/${arquivada.mensagem.id}/raw`,
      headers: auth(tokenA),
    });
    expect(Buffer.from(cru.rawPayload).toString('utf8')).toContain('Subject: Sem regra');
  });

  it('mantém Diversos como fallback e edita classe propagando para mensagens automáticas', async () => {
    const etiquetas = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/classifications`,
      headers: auth(tokenA),
    });
    expect(etiquetas.statusCode).toBe(200);
    expect(etiquetas.json().some(
      (item: { tipo: string; nomeCurto: string }) =>
        item.tipo === 'diversos' && item.nomeCurto === 'Diversos',
    )).toBe(true);

    const criada = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/classifications`,
      headers: auth(tokenA),
      payload: {
        tipo: 'pessoa',
        nomeCurto: 'Joao',
        regras: { remetentes: ['joao@exemplo.com'] },
      },
    });
    expect(criada.statusCode).toBe(201);

    const conta = await criarConta('joao');
    const arquivada = await withTenant(s.empresaA.id, (tx) => registrarMensagem(
      tx,
      s.empresaA.id,
      conta.id,
      {
        externalMessageId: 'joao-1@exemplo.com',
        raw: Buffer.from('From: joao@exemplo.com\r\n\r\nOi'),
        subject: 'Oi',
        fromAddress: 'joao@exemplo.com',
        bodyText: 'Oi',
      },
    ));
    expect(arquivada.anotacao?.etiqueta).toBe('Joao');

    const renomeada = await classixmailApp.inject({
      method: 'PATCH',
      url: `${PREFIXO}/classifications/${criada.json().id}`,
      headers: auth(tokenA),
      payload: { nomeCurto: 'João Silva' },
    });
    expect(renomeada.statusCode).toBe(200);
    expect(renomeada.json().nomeCurto).toBe('João Silva');

    const mensagens = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages?etiqueta=${encodeURIComponent('João Silva')}`,
      headers: auth(tokenA),
    });
    expect(mensagens.statusCode).toBe(200);
    expect(mensagens.json()).toHaveLength(1);
    expect(mensagens.json()[0].anotacao.etiqueta).toBe('João Silva');
  });

  it('isola contas, mensagens e cópia fiel entre tenants', async () => {
    const conta = await criarConta('isolada');
    const arquivada = await withTenant(s.empresaA.id, (tx) => registrarMensagem(
      tx,
      s.empresaA.id,
      conta.id,
      {
        externalMessageId: 'isolada@exemplo.com',
        raw: Buffer.from('From: isolada@exemplo.com\r\n\r\nSegredo'),
        subject: 'Isolada',
        fromAddress: 'isolada@exemplo.com',
      },
    ));

    const contasB = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/email-accounts`, headers: auth(tokenB),
    });
    expect(contasB.statusCode).toBe(200);
    expect(contasB.json()).toEqual([]);

    const mensagensB = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/messages`, headers: auth(tokenB),
    });
    expect(mensagensB.json()).toEqual([]);

    for (const rota of [
      `messages/${arquivada.mensagem.id}`,
      `messages/${arquivada.mensagem.id}/raw`,
      `messages/${arquivada.mensagem.id}/attachments`,
    ]) {
      const resposta = await classixmailApp.inject({
        method: 'GET', url: `${PREFIXO}/${rota}`, headers: auth(tokenB),
      });
      expect(resposta.statusCode).toBe(404);
    }

    const contasA = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/email-accounts`, headers: auth(tokenA),
    });
    expect(contasA.json().length).toBeGreaterThan(0);
  });

  it('bloqueia UPDATE e DELETE da cópia fiel e dos anexos', async () => {
    const conta = await criarConta('imutavel');
    const raw = Buffer.from(
      'From: imutavel@exemplo.com\r\nSubject: Original\r\n\r\nCorpo',
      'utf8',
    );
    const anexo = Buffer.from('nota fiscal', 'utf8');
    const arquivada = await withTenant(s.empresaA.id, (tx) => registrarMensagem(
      tx,
      s.empresaA.id,
      conta.id,
      {
        externalMessageId: 'imutavel@exemplo.com',
        raw,
        subject: 'Original',
        fromAddress: 'imutavel@exemplo.com',
        bodyText: 'Corpo',
        anexos: [{
          filename: 'nota.txt',
          contentType: 'text/plain',
          content: anexo,
        }],
      },
    ));

    const [registroAnexo] = await withTenant(s.empresaA.id, (tx) => tx
      .select({ id: attachments.id })
      .from(attachments)
      .where(eq(attachments.messageId, arquivada.mensagem.id)));
    expect(registroAnexo).toBeDefined();

    await esperarBloqueioImutavel(withTenant(s.empresaA.id, (tx) => tx
      .update(archivedMessages)
      .set({ subject: 'Adulterado' })
      .where(eq(archivedMessages.id, arquivada.mensagem.id))));

    await esperarBloqueioImutavel(withTenant(s.empresaA.id, (tx) => tx
      .delete(archivedMessages)
      .where(eq(archivedMessages.id, arquivada.mensagem.id))));

    await esperarBloqueioImutavel(withTenant(s.empresaA.id, (tx) => tx
      .update(attachments)
      .set({ filename: 'adulterado.txt' })
      .where(eq(attachments.id, registroAnexo.id))));

    await esperarBloqueioImutavel(withTenant(s.empresaA.id, (tx) => tx
      .delete(attachments)
      .where(eq(attachments.id, registroAnexo.id))));

    const depois = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages/${arquivada.mensagem.id}`,
      headers: auth(tokenA),
    });
    expect(depois.statusCode).toBe(200);
    expect(depois.json().mensagem.subject).toBe('Original');
    expect(depois.json().mensagem.rawSha256)
      .toBe(createHash('sha256').update(raw).digest('hex'));

    const cru = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/messages/${arquivada.mensagem.id}/raw`,
      headers: auth(tokenA),
    });
    expect(Buffer.from(cru.rawPayload).equals(raw)).toBe(true);
  });
});
