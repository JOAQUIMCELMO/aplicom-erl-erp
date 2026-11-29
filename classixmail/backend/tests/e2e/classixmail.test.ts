import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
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
import { emailOutbox } from '../../src/db/schema.js';
import { app as classixmailApp } from '../../src/server/app.js';
import { resetClassixmailDb } from '../helpers/db.js';

let s: Awaited<ReturnType<typeof seedFase1>>;
let tokenA: string;
let tokenB: string;

const PREFIXO = '/api/v1/classixmail';

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

interface Cenario {
  caixaId: string;
  dominioId: string;
  templateId: string;
  dominio: Record<string, unknown>;
  template: Record<string, unknown>;
}

async function criarCenario(
  prefix: string,
  opcoes: { verificarDominio?: boolean; aprovarTemplate?: boolean } = {},
): Promise<Cenario> {
  const caixa = await classixmailApp.inject({
    method: 'POST',
    url: `${PREFIXO}/mailboxes`,
    headers: auth(tokenA),
    payload: {
      name: `Caixa ${prefix}`,
      address: `${prefix}@empresa-a.com`,
    },
  });
  expect(caixa.statusCode).toBe(201);

  const dominio = await classixmailApp.inject({
    method: 'POST',
    url: `${PREFIXO}/domains`,
    headers: auth(tokenA),
    payload: { domain: `${prefix}.empresa-a.com` },
  });
  expect(dominio.statusCode).toBe(201);
  expect(dominio.json().status).toBe('pending');

  const template = await classixmailApp.inject({
    method: 'POST',
    url: `${PREFIXO}/templates`,
    headers: auth(tokenA),
    payload: {
      name: `Template ${prefix}`,
      subject: `Assunto ${prefix}`,
      body: `Corpo da mensagem ${prefix}`,
    },
  });
  expect(template.statusCode).toBe(201);
  expect(template.json()).toEqual(expect.objectContaining({
    version: 1, status: 'draft', approvedBy: null, approvedAt: null,
  }));

  let dominioFinal = dominio.json();
  if (opcoes.verificarDominio !== false) {
    const verificacao = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/domains/${dominio.json().id}/verify`,
      headers: auth(tokenA),
      payload: { actor: 'admin-interno', evidence: 'evidencia-documentada' },
    });
    expect(verificacao.statusCode).toBe(200);
    expect(verificacao.json().status).toBe('verified');
    dominioFinal = verificacao.json();
  }

  let templateFinal = template.json();
  if (opcoes.aprovarTemplate !== false) {
    const aprovacao = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/templates/${template.json().id}/approve`,
      headers: auth(tokenA),
      payload: { actor: 'gerente-interno' },
    });
    expect(aprovacao.statusCode).toBe(200);
    expect(aprovacao.json().status).toBe('approved');
    templateFinal = aprovacao.json();
  }

  return {
    caixaId: caixa.json().id,
    dominioId: dominio.json().id,
    templateId: template.json().id,
    dominio: dominioFinal,
    template: templateFinal,
  };
}

async function criarCampanha(prefix: string, emails: string[]) {
  const cenario = await criarCenario(prefix);
  const resposta = await classixmailApp.inject({
    method: 'POST',
    url: `${PREFIXO}/campaigns`,
    headers: auth(tokenA),
    payload: {
      name: `Campanha ${prefix}`,
      mailboxId: cenario.caixaId,
      domainId: cenario.dominioId,
      templateId: cenario.templateId,
      recipients: emails,
    },
  });
  expect(resposta.statusCode).toBe(201);
  expect(resposta.json().status).toBe('draft');

  const destinatarios = await classixmailApp.inject({
    method: 'GET',
    url: `${PREFIXO}/recipients?campaignId=${resposta.json().id}`,
    headers: auth(tokenA),
  });
  expect(destinatarios.statusCode).toBe(200);
  return { ...cenario, campanha: resposta.json(), destinatarios: destinatarios.json() };
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  const resposta = await coreApp.inject({
    method: 'POST',
    url: '/api/v1/auth/token',
    payload: {
      grant_type: 'client_credentials',
      client_id: s.classixmailClientId,
      client_secret: s.classixmailClientSecret,
    },
  });
  expect(resposta.statusCode).toBe(200);
  tokenA = resposta.json().access_token;

  tokenB = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_CLASSIXMAIL',
    tenantId: s.empresaB.id,
    scope: 'full',
  });

  // O JWKS é buscado por HTTP pelo CLASSIXMAIL; as demais chamadas usam inject.
  await coreApp.listen({ host: '127.0.0.1', port: 55_437 });
  await resetClassixmailDb();
  limparCacheToken();
});

afterAll(async () => {
  await classixmailApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('APLICOM CLASSIXMAIL — fatia vertical com Core real', () => {
  it('expõe health sem token e recusa rota de domínio sem token', async () => {
    const health = await classixmailApp.inject({
      method: 'GET', url: '/health',
    });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'APLICOM_CLASSIXMAIL' });

    const semToken = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/domains`,
    });
    expect(semToken.statusCode).toBe(401);
    expect(semToken.json().error.code).toBe('UNAUTHORIZED');
  });

  it('deduplica caixa e domínio por tenant e versiona template por nome', async () => {
    const cenario = await criarCenario('dedupe');

    const caixaRepetida = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/mailboxes`,
      headers: auth(tokenA),
      payload: {
        name: 'Outra caixa',
        address: `dedupe@empresa-a.com`.toUpperCase(),
      },
    });
    expect(caixaRepetida.statusCode).toBe(400);
    expect(caixaRepetida.json().error.code).toBe('INVALID_REQUEST');

    const dominioRepetido = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/domains`,
      headers: auth(tokenA),
      payload: { domain: 'DEDUPE.EMPRESA-A.COM' },
    });
    expect(dominioRepetido.statusCode).toBe(400);
    expect(dominioRepetido.json().error.code).toBe('INVALID_REQUEST');

    const novaVersao = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/templates`,
      headers: auth(tokenA),
      payload: {
        name: 'Template dedupe',
        subject: 'Nova versão',
        body: 'Corpo da nova versão',
      },
    });
    expect(novaVersao.statusCode).toBe(201);
    expect(novaVersao.json()).toEqual(expect.objectContaining({
      version: 2, status: 'draft',
    }));
  });

  it('verificação de domínio exige actor e evidence e registra aprovação interna', async () => {
    const cenario = await criarCenario('verificacao', {
      verificarDominio: false,
      aprovarTemplate: false,
    });
    expect(cenario.dominio.status).toBe('pending');

    for (const payload of [
      { evidence: 'evidencia-documentada' },
      { actor: 'admin-interno' },
      {},
    ]) {
      const resposta = await classixmailApp.inject({
        method: 'POST',
        url: `${PREFIXO}/domains/${cenario.dominioId}/verify`,
        headers: auth(tokenA),
        payload,
      });
      expect(resposta.statusCode).toBe(400);
      expect(resposta.json().error.code).toBe('INVALID_REQUEST');
    }

    const pendentes = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/domains`, headers: auth(tokenA),
    });
    expect(pendentes.json().find(
      (item: { id: string }) => item.id === cenario.dominioId,
    ).status).toBe('pending');

    const verificacao = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/domains/${cenario.dominioId}/verify`,
      headers: auth(tokenA),
      payload: { actor: 'admin-interno', evidence: 'evidencia-documentada' },
    });
    expect(verificacao.statusCode).toBe(200);
    expect(verificacao.json()).toEqual(expect.objectContaining({
      status: 'verified',
      verifiedBy: 'admin-interno',
      evidence: 'evidencia-documentada',
    }));
    expect(verificacao.json().verifiedAt).toBeTruthy();
  });

  it('CA-MAI-003: enviar sem domínio verificado falha e não grava envio', async () => {
    const cenario = await criarCenario('semdominio', {
      verificarDominio: false,
    });
    const campanha = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/campaigns`,
      headers: auth(tokenA),
      payload: {
        name: 'Campanha sem domínio',
        mailboxId: cenario.caixaId,
        domainId: cenario.dominioId,
        templateId: cenario.templateId,
        recipients: ['destino1@exemplo.com'],
      },
    });
    expect(campanha.statusCode).toBe(201);
    const id = campanha.json().id;

    const agendamento = await classixmailApp.inject({
      method: 'POST', url: `${PREFIXO}/campaigns/${id}/schedule`, headers: auth(tokenA),
    });
    expect(agendamento.statusCode).toBe(400);
    expect(agendamento.json().error.code).toBe('INVALID_REQUEST');

    const envio = await classixmailApp.inject({
      method: 'POST', url: `${PREFIXO}/campaigns/${id}/send`, headers: auth(tokenA),
    });
    expect(envio.statusCode).toBe(400);
    expect(envio.json().error.code).toBe('INVALID_REQUEST');

    const destinatarios = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/recipients?campaignId=${id}`, headers: auth(tokenA),
    });
    const chaves = destinatarios.json().map(
      (destinatario: { id: string }) => `classixmail-${id}-${destinatario.id}-send`,
    );
    const noCore = await adminDb.select().from(executions)
      .where(inArray(executions.idempotencyKey, chaves));
    expect(noCore).toHaveLength(0);

    const envios = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/campaigns/${id}/sends`, headers: auth(tokenA),
    });
    expect(envios.json()).toEqual([]);
  });

  it('template sem aprovação interna bloqueia o envio sem gravar sends', async () => {
    const cenario = await criarCenario('sematprovacao', {
      aprovarTemplate: false,
    });
    const campanha = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/campaigns`,
      headers: auth(tokenA),
      payload: {
        name: 'Campanha sem aprovação',
        mailboxId: cenario.caixaId,
        domainId: cenario.dominioId,
        templateId: cenario.templateId,
        recipients: ['destino2@exemplo.com'],
      },
    });
    expect(campanha.statusCode).toBe(201);
    const id = campanha.json().id;

    const envio = await classixmailApp.inject({
      method: 'POST', url: `${PREFIXO}/campaigns/${id}/send`, headers: auth(tokenA),
    });
    expect(envio.statusCode).toBe(400);
    expect(envio.json().error.code).toBe('INVALID_REQUEST');

    const envios = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/campaigns/${id}/sends`, headers: auth(tokenA),
    });
    expect(envios.json()).toEqual([]);
  });

  it('CA-MAI-006: destinatário com opt-out é ignorado antes da chamada ao Core', async () => {
    const cenario = await criarCampanha('optout', [
      'optout@exemplo.com', 'ativo@exemplo.com',
    ]);
    const id = cenario.campanha.id;
    const ignorado = cenario.destinatarios.find(
      (destinatario: { email: string }) => destinatario.email === 'optout@exemplo.com',
    );
    const enviado = cenario.destinatarios.find(
      (destinatario: { email: string }) => destinatario.email === 'ativo@exemplo.com',
    );

    const preferencia = await classixmailApp.inject({
      method: 'POST',
      url: `${PREFIXO}/recipients/${ignorado.id}/opt-out`,
      headers: auth(tokenA),
    });
    expect(preferencia.statusCode).toBe(200);
    expect(preferencia.json().optOut).toBe(true);

    const envio = await classixmailApp.inject({
      method: 'POST', url: `${PREFIXO}/campaigns/${id}/send`, headers: auth(tokenA),
    });
    expect(envio.statusCode).toBe(200);
    expect(envio.json()).toEqual(expect.objectContaining({
      enviados: 1, ignorados: 1,
    }));
    expect(envio.json().executions).toHaveLength(1);
    expect(envio.json().executions[0].recipient_id).toBe(enviado.id);

    const noCore = await adminDb.select().from(executions).where(
      eq(executions.idempotencyKey, `classixmail-${id}-${ignorado.id}-send`),
    );
    expect(noCore).toHaveLength(0);
  });

  it('RF-MAI-005: envio usa email.send do Core e grava execution_id e trace_id', async () => {
    const cenario = await criarCampanha('envio', [
      'um@exemplo.com', 'dois@exemplo.com',
    ]);
    const id = cenario.campanha.id;

    const agendamento = await classixmailApp.inject({
      method: 'POST', url: `${PREFIXO}/campaigns/${id}/schedule`, headers: auth(tokenA),
    });
    expect(agendamento.statusCode).toBe(200);
    expect(agendamento.json().status).toBe('scheduled');

    const envio = await classixmailApp.inject({
      method: 'POST', url: `${PREFIXO}/campaigns/${id}/send`, headers: auth(tokenA),
    });
    expect(envio.statusCode).toBe(200);
    const corpo = envio.json();
    expect(corpo.enviados).toBe(2);
    expect(corpo.ignorados).toBe(0);
    expect(corpo.executions).toHaveLength(2);

    const [registro] = await adminDb.select().from(executions)
      .where(eq(executions.id, corpo.executions[0].execution_id));
    expect(registro?.capabilityCode).toBe('email.send');
    expect(registro?.status).toBe('completed');
    expect(registro?.traceId).toBe(corpo.executions[0].trace_id);

    const chavesOutbox = corpo.executions.map(
      (execucao: { recipient_id: string }) =>
        `classixmail-${id}-${execucao.recipient_id}-send`,
    );
    const eventos = await withTenant(
      s.empresaA.id,
      (tx) => tx.select().from(emailOutbox)
        .where(inArray(emailOutbox.idempotencyKey, chavesOutbox)),
    );
    expect(eventos).toHaveLength(2);
    expect(eventos.every((evento) => evento.status === 'publicado')).toBe(true);
    expect(eventos.map((evento) => evento.executionId).sort()).toEqual(
      corpo.executions.map(
        (execucao: { execution_id: string }) => execucao.execution_id,
      ).sort(),
    );

    const sends = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/campaigns/${id}/sends`, headers: auth(tokenA),
    });
    expect(sends.json()).toHaveLength(2);
    expect(sends.json()[0]).toEqual(expect.objectContaining({
      campaignId: id,
      connectorVersion: '1.0.0',
    }));

    const campanha = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/campaigns/${id}`, headers: auth(tokenA),
    });
    expect(campanha.json().status).toBe('sent');
  });

  it('CA-MAI-002: repetir /send não duplica envios (local e Core)', async () => {
    const cenario = await criarCampanha('idempotencia', [
      'idem1@exemplo.com', 'idem2@exemplo.com',
    ]);
    const id = cenario.campanha.id;
    const primeiro = await classixmailApp.inject({
      method: 'POST', url: `${PREFIXO}/campaigns/${id}/send`, headers: auth(tokenA),
    });
    const segundo = await classixmailApp.inject({
      method: 'POST', url: `${PREFIXO}/campaigns/${id}/send`, headers: auth(tokenA),
    });

    expect(primeiro.statusCode).toBe(200);
    expect(segundo.statusCode).toBe(200);
    expect(segundo.json()).toEqual(primeiro.json());

    const sends = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/campaigns/${id}/sends`, headers: auth(tokenA),
    });
    expect(sends.json()).toHaveLength(2);

    const chaves = sends.json().map((registro: { idempotencyKey: string }) =>
      registro.idempotencyKey);
    expect(new Set(chaves).size).toBe(2);
    const noCore = await adminDb.select().from(executions)
      .where(inArray(executions.idempotencyKey, chaves));
    expect(noCore).toHaveLength(2);
  });

  it('CA-MAI-001: token da empresa B não vê dados da empresa A', async () => {
    const cenario = await criarCampanha('isolamento', ['isolado@exemplo.com']);
    const id = cenario.campanha.id;

    for (const rota of ['mailboxes', 'domains', 'templates', 'campaigns']) {
      const resposta = await classixmailApp.inject({
        method: 'GET', url: `${PREFIXO}/${rota}`, headers: auth(tokenB),
      });
      expect(resposta.statusCode).toBe(200);
      expect(resposta.json()).toEqual([]);
    }

    const campanha = await classixmailApp.inject({
      method: 'GET', url: `${PREFIXO}/campaigns/${id}`, headers: auth(tokenB),
    });
    expect(campanha.statusCode).toBe(404);

    const envio = await classixmailApp.inject({
      method: 'POST', url: `${PREFIXO}/campaigns/${id}/send`, headers: auth(tokenB),
    });
    expect(envio.statusCode).toBe(404);

    const destinatarios = await classixmailApp.inject({
      method: 'GET',
      url: `${PREFIXO}/recipients?campaignId=${id}`,
      headers: auth(tokenB),
    });
    expect(destinatarios.statusCode).toBe(404);
  });
});
