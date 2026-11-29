import {
  MESSAGES_PT_BR, RETRYABLE, type ErrorResponse,
} from '@aplicom/base';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigirHomologacao } from '../core/capacidades.js';
import { withTenant } from '../db/client.js';
import {
  buscarCobranca, criarCobranca, listarCobrancas,
} from '../domain/charges.js';
import {
  cancelarAssinatura, criarAssinatura, listarAssinaturas, pausarAssinatura,
  renovarAssinatura,
} from '../domain/subscriptions.js';
import {
  criarReembolso, listarReembolsos,
} from '../domain/refunds.js';
import { criarExtrato } from '../domain/statements.js';
import { conciliar, listarRevisoes } from '../domain/reconciliation.js';
import { criarDisputa, listarDisputas } from '../domain/disputes.js';
import { notificarCobranca } from '../domain/notifications.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import { AppError, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const PREFIXO = '/api/v1/classixpay';
const idParam = z.object({ id: z.uuid() }).strict();

/** O frontend envia datas simples; o Core/backend aceitam também ISO datetime. */
const dataOuDataHora = z.union([z.iso.date(), z.iso.datetime()]);

// Nenhum schema abaixo aceita PAN, CVV, token de gateway ou segredo.
const cobrancaSchema = z.object({
  orderReference: z.string().min(3).max(120),
  amountCents: z.number().int().positive(),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  dueDate: dataOuDataHora,
  customerEmail: z.email(),
}).strict();

const notificacaoSchema = z.object({
  message: z.string().max(4096).optional(),
}).strict();

const assinaturaSchema = z.object({
  name: z.string().min(2).max(200),
  amountCents: z.number().int().positive(),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  cycle: z.enum(['weekly', 'monthly', 'yearly']),
}).strict();

const acaoSchema = z.object({
  actor: z.string().min(1).max(120),
}).strict();

const reembolsoSchema = z.object({
  chargeId: z.uuid(),
  amountCents: z.number().int().positive(),
  actor: z.string().min(1).max(120),
  reason: z.string().min(1).max(2000),
}).strict();

const extratoSchema = z.object({
  chargeId: z.uuid(),
  externalId: z.string().min(1).max(200),
  amountCents: z.number().int().positive(),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  occurredAt: dataOuDataHora,
}).strict();

const disputaSchema = z.object({
  chargeId: z.uuid(),
  reason: z.string().min(1).max(2000),
  evidence: z.string().min(1).max(20_000),
  responsible: z.string().min(1).max(120),
  deadline: dataOuDataHora,
}).strict();

const preferenciaVisualSchema = z.object({
  ambiente: z.string()
    .regex(/^APC-COLOR-(00[1-9]|0[1-4][0-9]|050)$/)
    .nullable(),
  modo: z.enum(['claro', 'escuro']),
}).strict();

function erroDoCliente(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidato = error as { statusCode?: unknown; code?: unknown };
  return (
    typeof candidato.statusCode === 'number'
    && candidato.statusCode >= 400
    && candidato.statusCode < 500
  ) || (
    typeof candidato.code === 'string' && candidato.code.startsWith('FST_')
  );
}

export function installErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    let appError: AppError;
    if (isAppError(error)) {
      appError = error;
    } else if (error instanceof z.ZodError) {
      appError = new AppError('INVALID_REQUEST', undefined, {
        campos: error.issues.map((issue) => issue.path.join('.')),
      });
    } else if (erroDoCliente(error)) {
      appError = new AppError('INVALID_REQUEST');
    } else {
      console.error('[classixpay] erro interno não classificado', {
        traceId: request.traceId ?? '',
      });
      appError = new AppError('INTERNAL_ERROR');
    }

    const corpo: ErrorResponse = {
      success: false,
      error: {
        code: appError.code,
        message: appError.message === `Erro ${appError.code}.`
          ? MESSAGES_PT_BR[appError.code]
          : appError.message,
        retryable: RETRYABLE[appError.code],
        details: appError.details,
      },
      trace_id: request.traceId ?? '',
    };
    return reply.code(appError.statusCode).send(corpo);
  });
}

export async function rotasClassixpay(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM_CLASSIXPAY' }));

  // Cobranças ---------------------------------------------------------------
  app.post(`${PREFIXO}/charges`, async (request, reply) => {
    const body = cobrancaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const cobranca = await withTenant(
      tenantId, (tx) => criarCobranca(tx, tenantId, body),
    );
    return reply.code(201).send(cobranca);
  });

  app.get(`${PREFIXO}/charges`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarCobrancas(tx, tenantId));
  });

  app.get(`${PREFIXO}/charges/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => buscarCobranca(tx, tenantId, id));
  });

  // D17: nunca chama o Core, nunca grava execution e não altera a cobrança.
  app.post(`${PREFIXO}/charges/:id/authorize`, async () => {
    exigirHomologacao('payment.charge');
  });

  app.post(`${PREFIXO}/charges/:id/notify`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = notificacaoSchema.parse(request.body ?? {});
    const { tenantId } = autenticacao(request);
    return notificarCobranca(tenantId, id, request.traceId, body.message);
  });

  // Assinaturas -------------------------------------------------------------
  app.post(`${PREFIXO}/subscriptions`, async (request, reply) => {
    const body = assinaturaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const assinatura = await withTenant(
      tenantId, (tx) => criarAssinatura(tx, tenantId, body),
    );
    return reply.code(201).send(assinatura);
  });

  app.get(`${PREFIXO}/subscriptions`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarAssinaturas(tx, tenantId));
  });

  app.post(`${PREFIXO}/subscriptions/:id/pause`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => pausarAssinatura(tx, tenantId, id, actor),
    );
  });

  app.post(`${PREFIXO}/subscriptions/:id/cancel`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => cancelarAssinatura(tx, tenantId, id, actor),
    );
  });

  app.post(`${PREFIXO}/subscriptions/:id/renew`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => renovarAssinatura(tx, tenantId, id, actor),
    );
  });

  // Reembolsos --------------------------------------------------------------
  app.post(`${PREFIXO}/refunds`, async (request, reply) => {
    const body = reembolsoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const reembolso = await withTenant(
      tenantId, (tx) => criarReembolso(tx, tenantId, body),
    );
    return reply.code(201).send(reembolso);
  });

  // D17: nunca chama o Core e não autoriza estorno.
  app.post(`${PREFIXO}/refunds/:id/authorize`, async () => {
    exigirHomologacao('payment.refund');
  });

  app.get(`${PREFIXO}/refunds`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarReembolsos(tx, tenantId));
  });

  // Extratos, conciliação e disputas ---------------------------------------
  app.post(`${PREFIXO}/statements`, async (request, reply) => {
    const body = extratoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const extrato = await withTenant(
      tenantId, (tx) => criarExtrato(tx, tenantId, body),
    );
    return reply.code(201).send(extrato);
  });

  app.post(`${PREFIXO}/reconciliation`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => conciliar(tx, tenantId));
  });

  app.get(`${PREFIXO}/reconciliation/reviews`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarRevisoes(tx, tenantId));
  });

  app.post(`${PREFIXO}/disputes`, async (request, reply) => {
    const body = disputaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const disputa = await withTenant(
      tenantId, (tx) => criarDisputa(tx, tenantId, body),
    );
    return reply.code(201).send(disputa);
  });

  app.get(`${PREFIXO}/disputes`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarDisputas(tx, tenantId));
  });

  app.get(`${PREFIXO}/visual-preferences`, async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => resolverPreferenciaVisual(tx, auth));
  });

  app.put(`${PREFIXO}/visual-preferences`, async (request) => {
    const corpo = preferenciaVisualSchema.parse(request.body);
    const auth = autenticacao(request);
    return withTenant(
      auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, corpo),
    );
  });

  app.delete(`${PREFIXO}/visual-preferences`, async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, {
      ambiente: null, modo: 'claro',
    }));
  });

  // Nenhuma rota /webhooks existe: eventos de pagamento dependem de
  // payment.webhook_ingest, a homologar, e não são simulados neste backend.
}
