import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { capacidadeExecutavel } from '@aplicom/base';
import { eq } from 'drizzle-orm';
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
import {
  charges, emailOutbox, notifications, reconciliationReviews, statements,
  subscriptionEvents,
} from '../../src/db/schema.js';
import { app as classixpayApp } from '../../src/server/app.js';
import { resetClassixpayDb } from '../helpers/db.js';

let s: Awaited<ReturnType<typeof seedFase1>>;
let tokenA: string;
let tokenB: string;

const PREFIXO = '/api/v1/classixpay';

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

async function criarCobranca(
  orderReference: string,
  opcoes: { amountCents?: number; currency?: string } = {},
) {
  const dueDate = '2026-12-31T23:59:59Z';
  const resposta = await classixpayApp.inject({
    method: 'POST',
    url: `${PREFIXO}/charges`,
    headers: auth(tokenA),
    payload: {
      orderReference,
      amountCents: opcoes.amountCents ?? 10_000,
      currency: opcoes.currency ?? 'BRL',
      dueDate,
      customerEmail: 'cliente@exemplo.com',
    },
  });
  expect(resposta.statusCode).toBe(201);
  return { resposta, body: resposta.json(), dueDate };
}

async function execucoesDePagamento() {
  const todas = await adminDb.select().from(executions);
  return todas.filter((execucao) => execucao.capabilityCode?.startsWith('payment.'));
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  const resposta = await coreApp.inject({
    method: 'POST',
    url: '/api/v1/auth/token',
    payload: {
      grant_type: 'client_credentials',
      client_id: s.classixpayClientId,
      client_secret: s.classixpayClientSecret,
    },
  });
  expect(resposta.statusCode).toBe(200);
  tokenA = resposta.json().access_token;

  tokenB = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_CLASSIXPAY',
    tenantId: s.empresaB.id,
    scope: 'full',
  });

  // O JWKS é buscado por HTTP pelo CLASSIXPAY; as demais chamadas usam inject.
  await coreApp.listen({ host: '127.0.0.1', port: 55_441 });
  await resetClassixpayDb();
  limparCacheToken();
});

afterAll(async () => {
  await classixpayApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('APLICOM CLASSIXPAY — fatia vertical com Core real', () => {
  it('expõe health sem token e recusa rota de cobrança sem token', async () => {
    const health = await classixpayApp.inject({
      method: 'GET', url: '/health',
    });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'APLICOM_CLASSIXPAY' });

    const semToken = await classixpayApp.inject({
      method: 'GET', url: `${PREFIXO}/charges`,
    });
    expect(semToken.statusCode).toBe(401);
    expect(semToken.json().error.code).toBe('UNAUTHORIZED');
  });

  it('cria cobrança pendente com chave de idempotência derivada', async () => {
    const { body, dueDate } = await criarCobranca('PEDIDO-CRIACAO-002');
    expect(body).toEqual(expect.objectContaining({
      orderReference: 'PEDIDO-CRIACAO-002',
      idempotencyKey: 'classixpay-PEDIDO-CRIACAO-002-charge',
      amountCents: 10_000,
      currency: 'BRL',
      dueDate: new Date(dueDate).toISOString(),
      customerEmail: 'cliente@exemplo.com',
      status: 'pending_homologacao',
    }));
    expect(body.id).toBeTruthy();
    expect(body.createdAt).toBeTruthy();
    expect(body.updatedAt).toBeTruthy();

    const busca = await classixpayApp.inject({
      method: 'GET',
      url: `${PREFIXO}/charges/${body.id}`,
      headers: auth(tokenA),
    });
    expect(busca.statusCode).toBe(200);
    expect(busca.json().id).toBe(body.id);
  });

  it('repetir o mesmo pedido não duplica a cobrança', async () => {
    const primeiro = await criarCobranca('PEDIDO-IDEMPOTENCIA-003');
    const segundo = await criarCobranca('PEDIDO-IDEMPOTENCIA-003');
    expect(segundo.body.id).toBe(primeiro.body.id);
    expect(segundo.body.idempotencyKey).toBe(primeiro.body.idempotencyKey);

    const lista = await classixpayApp.inject({
      method: 'GET', url: `${PREFIXO}/charges`, headers: auth(tokenA),
    });
    const cobrancas = lista.json() as Array<{ orderReference: string }>;
    expect(cobrancas.filter(
      (cobranca) => cobranca.orderReference === 'PEDIDO-IDEMPOTENCIA-003',
    )).toHaveLength(1);
  });

  it('D17: /charges/:id/authorize é 403 sem Core, execution ou mudança de status', async () => {
    expect(capacidadeExecutavel('payment.charge')).toBe(false);
    const { body } = await criarCobranca('PEDIDO-AUTORIZACAO-004');

    const autorizacao = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/charges/${body.id}/authorize`,
      headers: auth(tokenA),
    });
    expect(autorizacao.statusCode).toBe(403);
    expect(autorizacao.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(autorizacao.json().error.message).toContain('homologação');

    const cobranca = await classixpayApp.inject({
      method: 'GET',
      url: `${PREFIXO}/charges/${body.id}`,
      headers: auth(tokenA),
    });
    expect(cobranca.json().status).toBe('pending_homologacao');
    expect(await execucoesDePagamento()).toEqual([]);
  });

  it('reembolso acima do valor da cobrança é recusado antes de gravar', async () => {
    const { body } = await criarCobranca('PEDIDO-REEMBOLSO-005', {
      amountCents: 5_000,
    });
    const resposta = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/refunds`,
      headers: auth(tokenA),
      payload: {
        chargeId: body.id,
        amountCents: 5_001,
        actor: 'operador-interno',
        reason: 'Valor acima do permitido',
      },
    });
    expect(resposta.statusCode).toBe(400);
    expect(resposta.json().error.code).toBe('INVALID_REQUEST');

    const lista = await classixpayApp.inject({
      method: 'GET', url: `${PREFIXO}/refunds`, headers: auth(tokenA),
    });
    expect((lista.json() as unknown[]).filter(
      (item) => (item as { chargeId: string }).chargeId === body.id,
    )).toEqual([]);
  });

  it('D17: reembolso válido permanece pendente e authorize é 403 sem execution', async () => {
    expect(capacidadeExecutavel('payment.refund')).toBe(false);
    const { body } = await criarCobranca('PEDIDO-REEMBOLSO-006', {
      amountCents: 9_000,
    });
    const reembolso = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/refunds`,
      headers: auth(tokenA),
      payload: {
        chargeId: body.id,
        amountCents: 2_000,
        actor: 'operador-interno',
        reason: 'Solicitação do cliente',
      },
    });
    expect(reembolso.statusCode).toBe(201);
    expect(reembolso.json().status).toBe('pending_homologacao');

    const autorizacao = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/refunds/${reembolso.json().id}/authorize`,
      headers: auth(tokenA),
    });
    expect(autorizacao.statusCode).toBe(403);
    expect(autorizacao.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(autorizacao.json().error.message).toContain('homologação');
    expect(await execucoesDePagamento()).toEqual([]);
  });

  it('/notify executa email.send real, registra ids e não duplica na repetição', async () => {
    const { body } = await criarCobranca('PEDIDO-NOTIFICACAO-007');
    const chave = `classixpay-${body.id}-notify`;

    const primeiro = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/charges/${body.id}/notify`,
      headers: auth(tokenA),
      payload: { message: 'Aviso interno de vencimento.' },
    });
    expect(primeiro.statusCode).toBe(200);
    expect(primeiro.json()).toEqual(expect.objectContaining({
      execution_id: expect.any(String),
      trace_id: expect.any(String),
      enviado: true,
    }));

    const [execucao] = await adminDb.select().from(executions)
      .where(eq(executions.id, primeiro.json().execution_id));
    expect(execucao?.capabilityCode).toBe('email.send');
    expect(execucao?.status).toBe('completed');
    expect(execucao?.idempotencyKey).toBe(chave);
    expect(execucao?.traceId).toBe(primeiro.json().trace_id);

    const registros = await withTenant(
      s.empresaA.id, (tx) => tx.select().from(notifications)
        .where(eq(notifications.chargeId, body.id)),
    );
    expect(registros).toHaveLength(1);
    expect(registros[0]?.idempotencyKey).toBe(chave);
    expect(registros[0]?.executionId).toBe(primeiro.json().execution_id);
    expect(registros[0]?.connectorVersion).toBe('1.0.0');

    const eventos = await withTenant(
      s.empresaA.id, (tx) => tx.select().from(emailOutbox)
        .where(eq(emailOutbox.idempotencyKey, chave)),
    );
    expect(eventos).toHaveLength(1);
    expect(eventos[0]?.status).toBe('publicado');
    expect(eventos[0]?.executionId).toBe(primeiro.json().execution_id);

    const segundo = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/charges/${body.id}/notify`,
      headers: auth(tokenA),
      payload: { message: 'Outra mensagem, mesma cobrança.' },
    });
    expect(segundo.statusCode).toBe(200);
    expect(segundo.json()).toEqual(primeiro.json());

    const aposRepeticao = await withTenant(
      s.empresaA.id, (tx) => tx.select().from(notifications)
        .where(eq(notifications.chargeId, body.id)),
    );
    expect(aposRepeticao).toHaveLength(1);
    const execucoes = await adminDb.select().from(executions)
      .where(eq(executions.idempotencyKey, chave));
    expect(execucoes).toHaveLength(1);
  });

  it('token da empresa B não vê cobranças da empresa A', async () => {
    const { body } = await criarCobranca('PEDIDO-ISOLAMENTO-008');

    const listaB = await classixpayApp.inject({
      method: 'GET', url: `${PREFIXO}/charges`, headers: auth(tokenB),
    });
    expect(listaB.statusCode).toBe(200);
    expect(listaB.json()).toEqual([]);

    const buscaB = await classixpayApp.inject({
      method: 'GET',
      url: `${PREFIXO}/charges/${body.id}`,
      headers: auth(tokenB),
    });
    expect(buscaB.statusCode).toBe(404);

    const notificacaoB = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/charges/${body.id}/notify`,
      headers: auth(tokenB),
    });
    expect(notificacaoB.statusCode).toBe(404);

    const listaA = await classixpayApp.inject({
      method: 'GET', url: `${PREFIXO}/charges`, headers: auth(tokenA),
    });
    expect((listaA.json() as Array<{ id: string }>).some(
      (cobranca) => cobranca.id === body.id,
    )).toBe(true);
  });

  it('conciliação gera revisão para extrato divergente sem duplicar ou pagar', async () => {
    const { body } = await criarCobranca('PEDIDO-CONCILIACAO-009');
    const extrato = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/statements`,
      headers: auth(tokenA),
      payload: {
        chargeId: body.id,
        externalId: 'EXTERNO-DIVERGENTE-009',
        amountCents: 12_000,
        currency: 'USD',
        occurredAt: '2026-11-01T10:00:00Z',
      },
    });
    expect(extrato.statusCode).toBe(201);

    const duplicado = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/statements`,
      headers: auth(tokenA),
      payload: {
        chargeId: body.id,
        externalId: 'EXTERNO-DIVERGENTE-009',
        amountCents: 99_999,
        currency: 'EUR',
        occurredAt: '2026-11-02T10:00:00Z',
      },
    });
    expect(duplicado.statusCode).toBe(201);
    expect(duplicado.json().id).toBe(extrato.json().id);

    const extratos = await withTenant(
      s.empresaA.id, (tx) => tx.select().from(statements)
        .where(eq(statements.externalId, 'EXTERNO-DIVERGENTE-009')),
    );
    expect(extratos).toHaveLength(1);

    const conciliacao = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/reconciliation`,
      headers: auth(tokenA),
    });
    expect(conciliacao.statusCode).toBe(200);
    expect(conciliacao.json()).toEqual({ analisados: 1, divergencias: 1 });

    const revisoes = await classixpayApp.inject({
      method: 'GET',
      url: `${PREFIXO}/reconciliation/reviews`,
      headers: auth(tokenA),
    });
    expect(revisoes.json()).toHaveLength(1);
    expect((revisoes.json() as Array<{ reason: string }>)[0]?.reason).toContain(
      'valor divergente',
    );
    expect((revisoes.json() as Array<{ reason: string }>)[0]?.reason).toContain(
      'moeda divergente',
    );
    const noBanco = await withTenant(
      s.empresaA.id, (tx) => tx.select().from(reconciliationReviews),
    );
    expect(noBanco).toHaveLength(1);

    const cobranca = await classixpayApp.inject({
      method: 'GET',
      url: `${PREFIXO}/charges/${body.id}`,
      headers: auth(tokenA),
    });
    expect(cobranca.json().status).toBe('pending_homologacao');
  });

  it('não expõe webhooks e registra disputa com responsável e prazo', async () => {
    const webhook = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/webhooks`,
      headers: auth(tokenA),
      payload: { event: 'payment.confirmed' },
    });
    expect(webhook.statusCode).toBe(404);

    const { body } = await criarCobranca('PEDIDO-DISPUTA-010');
    const disputa = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/disputes`,
      headers: auth(tokenA),
      payload: {
        chargeId: body.id,
        reason: 'Cliente contestou a cobrança',
        evidence: 'evidencia-anexada.pdf',
        responsible: 'analista-financeiro',
        deadline: '2026-12-05T18:00:00Z',
      },
    });
    expect(disputa.statusCode).toBe(201);
    expect(disputa.json()).toEqual(expect.objectContaining({
      chargeId: body.id,
      reason: 'Cliente contestou a cobrança',
      evidence: 'evidencia-anexada.pdf',
      responsible: 'analista-financeiro',
      deadline: new Date('2026-12-05T18:00:00Z').toISOString(),
    }));

    const lista = await classixpayApp.inject({
      method: 'GET', url: `${PREFIXO}/disputes`, headers: auth(tokenA),
    });
    expect(lista.json()).toHaveLength(1);
    expect(await execucoesDePagamento()).toEqual([]);
  });

  it('assinatura registra eventos de pausa, renovação e cancelamento', async () => {
    const criacao = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/subscriptions`,
      headers: auth(tokenA),
      payload: {
        name: 'Assinatura mensal',
        amountCents: 4_900,
        currency: 'BRL',
        cycle: 'monthly',
      },
    });
    expect(criacao.statusCode).toBe(201);
    expect(criacao.json().status).toBe('draft');
    expect(criacao.json().events).toEqual([]);
    const id = criacao.json().id as string;

    const pausa = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/subscriptions/${id}/pause`,
      headers: auth(tokenA),
      payload: { actor: 'operador-interno' },
    });
    expect(pausa.statusCode).toBe(200);
    expect(pausa.json().status).toBe('paused');

    const cancelamento = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/subscriptions/${id}/cancel`,
      headers: auth(tokenA),
      payload: { actor: 'operador-interno' },
    });
    expect(cancelamento.statusCode).toBe(200);
    expect(cancelamento.json().status).toBe('cancelled');
    expect(cancelamento.json().events.map(
      (evento: { type: string }) => evento.type,
    )).toEqual(['paused', 'cancelled']);

    // O frontend agenda a renovação depois do cancelamento: o evento é
    // registrado e o status permanece inalterado.
    const renovacao = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/subscriptions/${id}/renew`,
      headers: auth(tokenA),
      payload: { actor: 'operador-interno' },
    });
    expect(renovacao.statusCode).toBe(200);
    expect(renovacao.json().status).toBe('cancelled');
    expect(renovacao.json().events.map(
      (evento: { type: string }) => evento.type,
    )).toEqual(['paused', 'cancelled', 'renewal_scheduled']);

    const eventos = await withTenant(
      s.empresaA.id, (tx) => tx.select().from(subscriptionEvents)
        .where(eq(subscriptionEvents.subscriptionId, id)),
    );
    expect(eventos.map((evento) => evento.type).sort()).toEqual([
      'cancelled', 'paused', 'renewal_scheduled',
    ]);
    expect(eventos.every((evento) => evento.actor === 'operador-interno')).toBe(true);

    const lista = await classixpayApp.inject({
      method: 'GET', url: `${PREFIXO}/subscriptions`, headers: auth(tokenA),
    });
    expect(lista.statusCode).toBe(200);
    const naLista = (lista.json() as Array<{
      id: string; events: Array<{ type: string; actor: string; createdAt: string }>
    }>).find((assinatura) => assinatura.id === id);
    expect(naLista?.events.map((evento) => evento.type)).toEqual([
      'paused', 'cancelled', 'renewal_scheduled',
    ]);
    expect(naLista?.events.every(
      (evento) => typeof evento.createdAt === 'string' && evento.actor === 'operador-interno',
    )).toBe(true);
  });

  it('rejeita campos de cartão em vez de aceitá-los ou gravá-los', async () => {
    const resposta = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/charges`,
      headers: auth(tokenA),
      payload: {
        orderReference: 'PEDIDO-CARTAO-012',
        amountCents: 1_000,
        currency: 'BRL',
        dueDate: '2026-12-31T23:59:59Z',
        customerEmail: 'cliente@exemplo.com',
        cardNumber: '4111111111111111',
      },
    });
    expect(resposta.statusCode).toBe(400);
    expect(resposta.json().error.code).toBe('INVALID_REQUEST');

    const cobrancas = await withTenant(
      s.empresaA.id, (tx) => tx.select().from(charges)
        .where(eq(charges.orderReference, 'PEDIDO-CARTAO-012')),
    );
    expect(cobrancas).toEqual([]);
  });

  it('aceita datas simples do frontend em vencimento, extrato e prazo', async () => {
    const cobranca = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/charges`,
      headers: auth(tokenA),
      payload: {
        orderReference: 'PEDIDO-DATA-SIMPLES-013',
        amountCents: 1_000,
        currency: 'BRL',
        dueDate: '2026-12-01',
        customerEmail: 'cliente@exemplo.com',
      },
    });
    expect(cobranca.statusCode).toBe(201);
    expect(cobranca.json().dueDate).toBe('2026-12-01T00:00:00.000Z');

    const extrato = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/statements`,
      headers: auth(tokenA),
      payload: {
        chargeId: cobranca.json().id,
        externalId: 'EXTERNO-DATA-SIMPLES-013',
        amountCents: 1_000,
        currency: 'BRL',
        occurredAt: '2026-12-01',
      },
    });
    expect(extrato.statusCode).toBe(201);
    expect(extrato.json().occurredAt).toBe('2026-12-01T00:00:00.000Z');

    const disputa = await classixpayApp.inject({
      method: 'POST',
      url: `${PREFIXO}/disputes`,
      headers: auth(tokenA),
      payload: {
        chargeId: cobranca.json().id,
        reason: 'Prazo informado como data simples',
        evidence: 'evidencia-interna',
        responsible: 'gestor-e2e',
        deadline: '2026-12-10',
      },
    });
    expect(disputa.statusCode).toBe(201);
    expect(disputa.json().deadline).toBe('2026-12-10T00:00:00.000Z');
  });
});
