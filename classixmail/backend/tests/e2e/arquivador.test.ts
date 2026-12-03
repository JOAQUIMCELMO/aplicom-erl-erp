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
import { limparCacheToken } from '../../src/core/client.js';
import { fecharBanco, withTenant } from '../../src/db/client.js';
import { archivedMessages, attachments } from '../../src/db/schema.js';
import { registrarMensagem } from '../../src/domain/arquivador.js';
import { app as classixmailApp } from '../../src/server/app.js';
import { resetClassixmailDb } from '../helpers/db.js';

let s: Awaited<ReturnType<typeof seedFase1>>;
let tokenA: string;
let tokenB: string;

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

async function criarConta(prefix: string, provider = 'yahoo') {
  const resposta = await classixmailApp.inject({
    method: 'POST',
    url: `${PREFIXO}/email-accounts`,
    headers: auth(tokenA),
    payload: {
      provider,
      providerDisplayName: provider === 'yahoo' ? 'Yahoo' : 'Gmail',
      externalAccountRef: `${prefix}@${provider}.com`,
      secretRef: `core://secret/${prefix}`,
    },
  });
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string };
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
});

afterAll(async () => {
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

  it('não envia nem recebe: sincronização responde 403 antes de auth e corpo', async () => {
    const conta = await criarConta('sync-bloqueado');
    const antes = await adminDb.select().from(executions);

    const semToken = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/email-accounts/${conta.id}/sync`,
      payload: { cursor: 'ignorado' },
    });
    expect(semToken.statusCode).toBe(403);
    expect(semToken.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(semToken.json().error.details).toEqual(expect.objectContaining({
      capability: 'email.inbox_sync',
      situacao: 'a_homologar',
    }));

    const comToken = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/email-accounts/${conta.id}/sync`,
      headers: auth(tokenA),
      payload: {},
    });
    expect(comToken.statusCode).toBe(403);
    expect(comToken.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');

    const depois = await adminDb.select().from(executions);
    expect(depois).toHaveLength(antes.length);

    const mensagens = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/messages`, headers: auth(tokenA),
    });
    expect(mensagens.json()).toEqual([]);
  });

  it('cadastra conta, etiqueta por regra e arquiva cópia fiel com anexo', async () => {
    const conta = await criarConta('arquivo-a');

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
      providerDisplayName: 'Yahoo',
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
