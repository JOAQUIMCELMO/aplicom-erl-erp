import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigirHomologacao } from '../core/capacidades.js';
import { withTenant } from '../db/client.js';
import { criarLoteContabil, listarLotesContabeis } from '../domain/accounting.js';
import { criarAdiantamento, listarAdiantamentos } from '../domain/advances.js';
import {
  criarFechamento, fecharPeriodo, listarFechamentos, reabrirPeriodo,
} from '../domain/closings.js';
import {
  buscarDespesaView, criarDespesa, decidirDespesa, listarDespesas,
  listarEventosDespesa, submeterDespesa,
} from '../domain/expenses.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import { criarPolitica, listarPoliticas } from '../domain/policies.js';
import { liquidarAdiantamento } from '../domain/settlements.js';
import { AppError, envelopeErro, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const PREFIXO = '/api/v1/classixpresto';
const idParam = z.object({ id: z.uuid() }).strict();
const periodoSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const dataIso = z.string().min(1)
  .refine((valor) => !Number.isNaN(Date.parse(valor)), {
    message: 'A data deve ser uma string ISO válida.',
  })
  .transform((valor) => new Date(valor));

// Nenhum schema abaixo aceita credencial fiscal, token bancário, dado de
// cartão, webhook ou chave de assinatura: todos são estritamente fechados.
const politicaSchema = z.object({
  category: z.string().min(2).max(60),
  costCenter: z.string().min(2).max(60).optional(),
  maxAutoApproveCents: z.number().int().positive(),
  firstApprover: z.string().min(2).max(120),
  secondApprover: z.string().min(2).max(120),
  secondThresholdCents: z.number().int().positive(),
  recipientEmail: z.email(),
}).strict();

const despesaSchema = z.object({
  description: z.string().min(2).max(200),
  amountCents: z.number().int().positive(),
  currency: z.string().length(3),
  category: z.string().min(2).max(60),
  costCenter: z.string().min(2).max(60),
  spentAt: dataIso,
  receiptKey: z.string().min(3).max(120),
  advanceId: z.uuid().optional(),
}).strict();

const acaoSchema = z.object({
  actor: z.string().min(1).max(120),
}).strict();

const aprovacaoSchema = z.object({
  actor: z.string().min(1).max(120),
  parecer: z.string().max(500).optional(),
}).strict();

const rejeicaoSchema = z.object({
  actor: z.string().min(1).max(120),
  parecer: z.string().min(3).max(500),
}).strict();

const adiantamentoSchema = z.object({
  collaboratorKey: z.string().min(3).max(120),
  amountCents: z.number().int().positive(),
  currency: z.string().length(3),
}).strict();

const liquidacaoSchema = z.object({
  advanceId: z.uuid(),
  actor: z.string().min(1).max(120),
}).strict();

const fechamentoSchema = z.object({
  period: periodoSchema,
  closesAt: dataIso,
}).strict();

const reaberturaSchema = z.object({
  actor: z.string().min(1).max(120),
  justification: z.string().min(5).max(500),
}).strict();

const loteSchema = z.object({ period: periodoSchema }).strict();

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
      console.error('[classixpresto] erro interno não classificado', {
        traceId: request.traceId ?? '',
      });
      appError = new AppError('INTERNAL_ERROR');
    }

    return reply.code(appError.statusCode).send(
      envelopeErro(appError, request.traceId ?? ''),
    );
  });
}

export async function rotasClassixPresto(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM_CLASSIXPRESTO' }));

  // Políticas ---------------------------------------------------------------
  app.post(`${PREFIXO}/policies`, async (request, reply) => {
    const body = politicaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const politica = await withTenant(
      tenantId, (tx) => criarPolitica(tx, tenantId, body),
    );
    return reply.code(201).send(politica);
  });

  app.get(`${PREFIXO}/policies`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarPoliticas(tx, tenantId));
  });

  // Despesas ----------------------------------------------------------------
  app.post(`${PREFIXO}/expenses`, async (request, reply) => {
    const body = despesaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const despesa = await withTenant(
      tenantId, (tx) => criarDespesa(tx, tenantId, body),
    );
    return reply.code(201).send(despesa);
  });

  app.get(`${PREFIXO}/expenses`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarDespesas(tx, tenantId));
  });

  app.get(`${PREFIXO}/expenses/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => buscarDespesaView(tx, tenantId, id));
  });

  app.post(`${PREFIXO}/expenses/:id/submit`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => submeterDespesa(tx, tenantId, id, actor));
  });

  app.post(`${PREFIXO}/expenses/:id/approve`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = aprovacaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return decidirDespesa(tenantId, id, 'approve', body, request.traceId);
  });

  app.post(`${PREFIXO}/expenses/:id/reject`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = rejeicaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return decidirDespesa(tenantId, id, 'reject', body, request.traceId);
  });

  // D17: fiscal.document_process e payment.refund estão a homologar. As rotas
  // não validam parâmetros ou corpo, não chamam o Core, não gravam execução e
  // não alteram status — a negação acontece antes de qualquer leitura.
  app.post(`${PREFIXO}/expenses/:id/process-document`, async () => {
    exigirHomologacao('fiscal.document_process');
  });

  app.post(`${PREFIXO}/expenses/:id/reimburse`, async () => {
    exigirHomologacao('payment.refund');
  });

  app.get(`${PREFIXO}/expenses/:id/events`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarEventosDespesa(tx, tenantId, id));
  });

  // Adiantamentos -----------------------------------------------------------
  app.post(`${PREFIXO}/advances`, async (request, reply) => {
    const body = adiantamentoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const adiantamento = await withTenant(
      tenantId, (tx) => criarAdiantamento(tx, tenantId, body),
    );
    return reply.code(201).send(adiantamento);
  });

  app.get(`${PREFIXO}/advances`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarAdiantamentos(tx, tenantId));
  });

  app.post(`${PREFIXO}/expenses/:id/settle-advance`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = liquidacaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => liquidarAdiantamento(
      tx, tenantId, id, body.advanceId, body.actor,
    ));
  });

  // Fechamentos -------------------------------------------------------------
  app.post(`${PREFIXO}/closings`, async (request, reply) => {
    const body = fechamentoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const fechamento = await withTenant(
      tenantId, (tx) => criarFechamento(tx, tenantId, body),
    );
    return reply.code(201).send(fechamento);
  });

  app.get(`${PREFIXO}/closings`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarFechamentos(tx, tenantId));
  });

  app.post(`${PREFIXO}/closings/:id/close`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => fecharPeriodo(tx, tenantId, id, actor));
  });

  app.post(`${PREFIXO}/closings/:id/reopen`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = reaberturaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => reabrirPeriodo(
      tx, tenantId, id, body.actor, body.justification,
    ));
  });

  // Contabilidade -----------------------------------------------------------
  app.post(`${PREFIXO}/accounting-batches`, async (request, reply) => {
    const { period } = loteSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const lote = await withTenant(
      tenantId, (tx) => criarLoteContabil(tx, tenantId, period),
    );
    return reply.code(201).send(lote);
  });

  app.get(`${PREFIXO}/accounting-batches`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarLotesContabeis(tx, tenantId));
  });

  // COLOR STUDIO: preferência visual resolvida do token, sem estado no Vision.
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

  // Nenhuma rota /webhooks existe: eventos externos não são simulados e
  // nenhuma capacidade de nota fiscal ou reembolso é executada.
}
