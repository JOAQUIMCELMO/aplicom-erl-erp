import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { emitirToken } from '../../../../aplicom-core/src/modules/auth/token.service.js';
import { executions } from '../../../../aplicom-core/src/db/schema.js';
import { fecharBanco, withTenant } from '../../src/db/client.js';
import { emailOutbox } from '../../src/db/schema.js';
import { app as rcafacilApp } from '../../src/server/app.js';
import { resetRcafacilDb } from '../helpers/db.js';

let s: Awaited<ReturnType<typeof seedFase1>>;
let tokenA: string;
let tokenB: string;

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

async function criarCenario(prefix: string) {
  const contato = await rcafacilApp.inject({
    method: 'POST',
    url: '/api/v1/rcafacil/contacts',
    headers: auth(tokenA),
    payload: {
      name: `${prefix} Silva`,
      email: `${prefix}@exemplo.com`,
      kind: 'person',
    },
  });
  expect(contato.statusCode).toBe(201);

  const oportunidade = await rcafacilApp.inject({
    method: 'POST',
    url: '/api/v1/rcafacil/opportunities',
    headers: auth(tokenA),
    payload: {
      contactId: contato.json().id,
      title: `Oportunidade ${prefix}`,
      amountCents: 100_000,
      stage: 'proposal',
      probability: 50,
      ownerId: 'vendedor-1',
    },
  });
  expect(oportunidade.statusCode).toBe(201);

  return { contato: contato.json(), oportunidade: oportunidade.json() };
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  const resposta = await coreApp.inject({
    method: 'POST',
    url: '/api/v1/auth/token',
    payload: {
      grant_type: 'client_credentials',
      client_id: s.clientId,
      client_secret: s.clientSecret,
    },
  });
  expect(resposta.statusCode).toBe(200);
  tokenA = resposta.json().access_token;

  tokenB = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_RCAFACIL',
    tenantId: s.empresaB.id,
    scope: 'full',
  });

  await coreApp.listen({ host: '127.0.0.1', port: 55_433 });
  await resetRcafacilDb();
});

afterAll(async () => {
  await rcafacilApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('APLICOM RCAFácil — fatia vertical com Core real', () => {
  it('expõe health sem autenticação', async () => {
    const resposta = await rcafacilApp.inject({ method: 'GET', url: '/health' });
    expect(resposta.statusCode).toBe(200);
    expect(resposta.json().app).toBe('APLICOM_RCAFACIL');
  });

  it('recusa rota de domínio sem token do Core', async () => {
    const resposta = await rcafacilApp.inject({
      method: 'GET',
      url: '/api/v1/rcafacil/contacts',
    });
    expect(resposta.statusCode).toBe(401);
    expect(resposta.json().error.code).toBe('UNAUTHORIZED');
  });

  it('RF-RCAFACIL-001: deduplica contato por e-mail dentro do tenant', async () => {
    const { contato } = await criarCenario('dedupe');
    const repetido = await rcafacilApp.inject({
      method: 'POST',
      url: '/api/v1/rcafacil/contacts',
      headers: auth(tokenA),
      payload: {
        name: 'Outro Nome',
        email: contato.email.toUpperCase(),
        kind: 'organization',
      },
    });
    expect(repetido.statusCode).toBe(400);
    expect(repetido.json().error.code).toBe('INVALID_REQUEST');
  });

  it('RF-RCAFACIL-002 / CA-RCAFACIL-002: mover etapa grava ator, motivo e histórico', async () => {
    const { oportunidade } = await criarCenario('etapas');
    const movimento = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/opportunities/${oportunidade.id}/move`,
      headers: auth(tokenA),
      payload: {
        toStage: 'negotiation',
        actor: 'vendedor-1',
        reason: 'cliente pediu condições especiais',
      },
    });
    expect(movimento.statusCode).toBe(200);
    expect(movimento.json().stage).toBe('negotiation');

    const historico = await rcafacilApp.inject({
      method: 'GET',
      url: `/api/v1/rcafacil/opportunities/${oportunidade.id}/history`,
      headers: auth(tokenA),
    });
    expect(historico.statusCode).toBe(200);
    expect(historico.json()).toHaveLength(2);
    expect(historico.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({
        fromStage: null,
        toStage: 'proposal',
        actor: 'vendedor-1',
      }),
      expect.objectContaining({
        fromStage: 'proposal',
        toStage: 'negotiation',
        actor: 'vendedor-1',
        reason: 'cliente pediu condições especiais',
      }),
    ]));
  });

  it('CA-RCAFACIL-003: envio usa o Core e devolve execution_id e trace_id', async () => {
    const { oportunidade } = await criarCenario('envio');
    const proposta = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/opportunities/${oportunidade.id}/proposals`,
      headers: auth(tokenA),
      payload: { content: 'Proposta comercial detalhada para o cliente.' },
    });
    expect(proposta.statusCode).toBe(201);
    const id = proposta.json().id;

    const submissao = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/proposals/${id}/submit`,
      headers: auth(tokenA),
    });
    expect(submissao.json().status).toBe('pending_approval');

    const aprovacao = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/proposals/${id}/approve`,
      headers: auth(tokenA),
      payload: { actor: 'gerente-1' },
    });
    expect(aprovacao.statusCode).toBe(200);
    expect(aprovacao.json().approvedBy).toBe('gerente-1');

    const envio = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/proposals/${id}/send`,
      headers: auth(tokenA),
    });
    expect(envio.statusCode).toBe(200);
    const corpo = envio.json();
    expect(corpo.success).toBe(true);
    expect(corpo.execution_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(corpo.trace_id).toBeTruthy();

    const [registro] = await adminDb
      .select()
      .from(executions)
      .where(eq(executions.id, corpo.execution_id));
    expect(registro?.capabilityCode).toBe('email.send');
    expect(registro?.status).toBe('completed');
    expect(registro?.traceId).toBe(corpo.trace_id);

    const eventos = await withTenant(s.empresaA.id, (tx) => tx
      .select().from(emailOutbox)
      .where(eq(emailOutbox.idempotencyKey, `rcafacil-${id}-v1-send`)));
    expect(eventos).toHaveLength(1);
    expect(eventos[0]?.status).toBe('publicado');
    expect(eventos[0]?.executionId).toBe(corpo.execution_id);
  });

  it('bloqueia envio de proposta não aprovada e repete envio sem duplicar', async () => {
    const { oportunidade } = await criarCenario('idem');
    const proposta = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/opportunities/${oportunidade.id}/proposals`,
      headers: auth(tokenA),
      payload: { content: 'Proposta comercial aguardando aprovação.' },
    });
    const id = proposta.json().id;

    const bloqueado = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/proposals/${id}/send`,
      headers: auth(tokenA),
    });
    expect(bloqueado.statusCode).toBe(400);

    await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/proposals/${id}/submit`,
      headers: auth(tokenA),
    });
    await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/proposals/${id}/approve`,
      headers: auth(tokenA),
      payload: { actor: 'gerente-1' },
    });

    const primeiro = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/proposals/${id}/send`,
      headers: auth(tokenA),
    });
    const segundo = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/proposals/${id}/send`,
      headers: auth(tokenA),
    });
    expect(segundo.statusCode).toBe(200);
    expect(segundo.json().execution_id).toBe(primeiro.json().execution_id);

    const registros = await adminDb
      .select()
      .from(executions)
      .where(eq(executions.idempotencyKey, `rcafacil-${id}-v1-send`));
    expect(registros).toHaveLength(1);
  });

  it('CA-RCAFACIL-001: tenants não veem dados uns dos outros', async () => {
    const { oportunidade } = await criarCenario('isolamento');
    const contatos = await rcafacilApp.inject({
      method: 'GET',
      url: '/api/v1/rcafacil/contacts',
      headers: auth(tokenB),
    });
    expect(contatos.statusCode).toBe(200);
    expect(contatos.json()).toEqual([]);

    const historico = await rcafacilApp.inject({
      method: 'GET',
      url: `/api/v1/rcafacil/opportunities/${oportunidade.id}/history`,
      headers: auth(tokenB),
    });
    expect(historico.statusCode).toBe(404);
  });

  it('token pendente de MFA não acessa o domínio do RCAFácil', async () => {
    const pendente = emitirToken({
      subjectType: 'user',
      subjectId: uuidv7(),
      appId: 'APLICOM_RCAFACIL',
      tenantId: s.empresaA.id,
      scope: 'mfa_pending',
    });
    const resposta = await rcafacilApp.inject({
      method: 'GET',
      url: '/api/v1/rcafacil/contacts',
      headers: auth(pendente),
    });
    expect(resposta.statusCode).toBe(401);
  });

  it('CA-RCAFACIL-004: comissão ignora proposta sem aprovação', async () => {
    const aprovada = await criarCenario('comissao');
    const rascunho = await criarCenario('rascunho');

    const propostaA = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/opportunities/${aprovada.oportunidade.id}/proposals`,
      headers: auth(tokenA),
      payload: { content: 'Proposta aprovada para cálculo de comissão.' },
    });
    await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/proposals/${propostaA.json().id}/submit`,
      headers: auth(tokenA),
    });
    await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/proposals/${propostaA.json().id}/approve`,
      headers: auth(tokenA),
      payload: { actor: 'gerente-1' },
    });
    const propostaRascunho = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/opportunities/${rascunho.oportunidade.id}/proposals`,
      headers: auth(tokenA),
      payload: { content: 'Proposta que nunca foi aprovada internamente.' },
    });
    expect(propostaRascunho.statusCode).toBe(201);

    const antes = await rcafacilApp.inject({
      method: 'GET',
      url: '/api/v1/rcafacil/commissions',
      headers: auth(tokenA),
    });
    const idsAntes = new Set(antes.json().map((item: { id: string }) => item.id));

    const calculo = await rcafacilApp.inject({
      method: 'POST',
      url: '/api/v1/rcafacil/commissions/calculate',
      headers: auth(tokenA),
      payload: { rateBps: 1000 },
    });
    expect(calculo.statusCode).toBe(200);

    const comissoes = await rcafacilApp.inject({
      method: 'GET',
      url: '/api/v1/rcafacil/commissions',
      headers: auth(tokenA),
    });
    const novas = comissoes.json().filter(
      (item: { id: string }) => !idsAntes.has(item.id),
    );
    expect(novas.length).toBe(calculo.json().criadas);
    expect(novas.length).toBeGreaterThan(0);
    expect(novas.map((item: { proposalId: string }) => item.proposalId))
      .toContain(propostaA.json().id);
    expect(novas.map((item: { proposalId: string }) => item.proposalId))
      .not.toContain(propostaRascunho.json().id);
    expect(novas.find(
      (item: { proposalId: string }) => item.proposalId === propostaA.json().id,
    )).toEqual(expect.objectContaining({
      amountCents: 10_000,
      status: 'pending',
    }));
  });

  it('RF-RCAFACIL-006/008: metas e previsão usam somente dados do tenant', async () => {
    const meta = await rcafacilApp.inject({
      method: 'POST',
      url: '/api/v1/rcafacil/goals',
      headers: auth(tokenA),
      payload: {
        ownerId: 'vendedor-1',
        periodStart: '2026-01-01',
        periodEnd: '2026-12-31',
        targetCents: 1_000_000,
      },
    });
    expect(meta.statusCode).toBe(201);

    const metas = await rcafacilApp.inject({
      method: 'GET',
      url: '/api/v1/rcafacil/goals',
      headers: auth(tokenA),
    });
    expect(metas.statusCode).toBe(200);
    expect(metas.json()[0]).toEqual(expect.objectContaining({
      atingido_cents: 0,
      percentual: 0,
    }));

    const previsao = await rcafacilApp.inject({
      method: 'GET',
      url: '/api/v1/rcafacil/forecast',
      headers: auth(tokenA),
    });
    expect(previsao.statusCode).toBe(200);
    expect(previsao.json().total_cents).toBeGreaterThan(0);
  });

  it('metas reconhecem o valor na data em que a etapa closed_won foi registrada', async () => {
    const meta = await rcafacilApp.inject({
      method: 'POST',
      url: '/api/v1/rcafacil/goals',
      headers: auth(tokenA),
      payload: {
        ownerId: 'vendedor-metas',
        periodStart: '2026-01-01',
        periodEnd: '2026-12-31',
        targetCents: 200_000,
      },
    });
    expect(meta.statusCode).toBe(201);

    const contato = await rcafacilApp.inject({
      method: 'POST',
      url: '/api/v1/rcafacil/contacts',
      headers: auth(tokenA),
      payload: {
        name: 'Contato metas', email: 'metas@exemplo.com', kind: 'person',
      },
    });
    const oportunidade = await rcafacilApp.inject({
      method: 'POST',
      url: '/api/v1/rcafacil/opportunities',
      headers: auth(tokenA),
      payload: {
        contactId: contato.json().id,
        title: 'Oportunidade vencida no período',
        amountCents: 100_000,
        stage: 'proposal',
        probability: 50,
        ownerId: 'vendedor-metas',
      },
    });
    expect(oportunidade.statusCode).toBe(201);

    const movimento = await rcafacilApp.inject({
      method: 'POST',
      url: `/api/v1/rcafacil/opportunities/${oportunidade.json().id}/move`,
      headers: auth(tokenA),
      payload: { toStage: 'closed_won', actor: 'ana', reason: 'Negociação fechada.' },
    });
    expect(movimento.statusCode).toBe(200);

    const metas = await rcafacilApp.inject({
      method: 'GET',
      url: '/api/v1/rcafacil/goals',
      headers: auth(tokenA),
    });
    expect(metas.statusCode).toBe(200);
    const encontrada = metas.json().find(
      (item: { ownerId: string }) => item.ownerId === 'vendedor-metas',
    );
    expect(encontrada).toEqual(expect.objectContaining({
      atingido_cents: 100_000,
      percentual: 50,
    }));
  });

  it('COLOR STUDIO: resolve hierarquia aplicativo > usuário > padrão por tenant', async () => {
    const tokenAppB = emitirToken({
      subjectType: 'app',
      subjectId: uuidv7(),
      appId: 'APLICOM_RCAFACIL',
      tenantId: s.empresaB.id,
      scope: 'full',
    });
    const obter = (token: string) => rcafacilApp.inject({
      method: 'GET',
      url: '/api/v1/rcafacil/visual-preferences',
      headers: auth(token),
    });
    const salvar = (token: string, ambiente: string, modo: 'claro' | 'escuro') =>
      rcafacilApp.inject({
        method: 'PUT',
        url: '/api/v1/rcafacil/visual-preferences',
        headers: auth(token),
        payload: { ambiente, modo },
      });
    const remover = (token: string) => rcafacilApp.inject({
      method: 'DELETE',
      url: '/api/v1/rcafacil/visual-preferences',
      headers: auth(token),
    });

    expect((await obter(tokenB)).json()).toEqual({
      ambiente: null, modo: 'claro', origem: 'padrao', escopoEscrita: 'usuario',
    });

    const invalida = await rcafacilApp.inject({
      method: 'PUT',
      url: '/api/v1/rcafacil/visual-preferences',
      headers: auth(tokenB),
      payload: { ambiente: 'APC-COLOR-999', modo: 'claro' },
    });
    expect(invalida.statusCode).toBe(400);
    expect(invalida.json().error.code).toBe('INVALID_REQUEST');

    const personalizada = await salvar(tokenB, 'APC-CUSTOM-RCAFACIL-01', 'escuro');
    expect(personalizada.statusCode).toBe(200);
    expect((await obter(tokenB)).json()).toEqual(expect.objectContaining({
      ambiente: 'APC-CUSTOM-RCAFACIL-01', origem: 'usuario', modo: 'escuro',
    }));
    expect((await salvar(tokenB, 'APC-CUSTOM-OUTRA', 'claro')).statusCode).toBe(400);

    const gravado = await salvar(tokenB, 'APC-COLOR-012', 'claro');
    expect(gravado.statusCode).toBe(200);
    expect((await obter(tokenB)).json()).toEqual(expect.objectContaining({
      ambiente: 'APC-COLOR-012', origem: 'usuario', escopoEscrita: 'usuario',
    }));

    await salvar(tokenAppB, 'APC-COLOR-020', 'escuro');
    expect((await obter(tokenB)).json()).toEqual(expect.objectContaining({
      ambiente: 'APC-COLOR-020', modo: 'escuro', origem: 'aplicativo',
    }));
    expect((await obter(tokenA)).json().ambiente).toBeNull();

    await remover(tokenAppB);
    expect((await obter(tokenB)).json()).toEqual(expect.objectContaining({
      ambiente: 'APC-COLOR-012', origem: 'usuario',
    }));
    await remover(tokenB);
    expect((await obter(tokenB)).json().origem).toBe('padrao');
  });
});
