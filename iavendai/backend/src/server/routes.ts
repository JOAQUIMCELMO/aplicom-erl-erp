import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigirHomologacao } from '../core/capacidades.js';
import { withTenant } from '../db/client.js';
import { listarContas, criarConta, reclassificarConta } from '../domain/accounts.js';
import {
  criarLancamento, estornarLancamento,
} from '../domain/journal.js';
import {
  criarItem, criarLocal, listarSaldos, registrarMovimento,
} from '../domain/inventory.js';
import {
  criarCentroCusto, criarDepartamento, criarOrganizacao,
  listarCentrosCusto, listarDepartamentos, listarOrganizacoes,
} from '../domain/organizations.js';
import {
  criarPeriodo, fecharPeriodo,
} from '../domain/periods.js';
import {
  conciliar, registrarLinhaExtrato, revisarConciliacao,
} from '../domain/reconciliation.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import { balanco, dre, fluxoDeCaixa } from '../domain/reports.js';
import { AppError, envelopeErro, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const PREFIXO = '/api/v1/iavendai';
const idParam = z.object({ id: z.uuid() }).strict();
const dataIso = z.string().min(1)
  .refine((valor) => !Number.isNaN(Date.parse(valor)), {
    message: 'A data deve ser uma string ISO válida.',
  })
  .transform((valor) => new Date(valor));

// Nenhum schema abaixo aceita credencial fiscal/bancária/de fornecedor, token,
// chave de API, cartão ou webhook: todos são fechados.
const estruturaSchema = z.object({
  code: z.string().min(1).max(60),
  name: z.string().min(2).max(160),
  parentId: z.uuid().optional(),
}).strict();

const contaSchema = z.object({
  code: z.string().min(1).max(60),
  name: z.string().min(2).max(160),
  type: z.enum(['asset', 'liability', 'equity', 'revenue', 'expense']),
  parentId: z.uuid().optional(),
  active: z.boolean().optional(),
  validFrom: dataIso.optional(),
}).strict();

const reclassificacaoSchema = z.object({
  newCode: z.string().min(1).max(60),
  validFrom: dataIso.optional(),
  actor: z.string().min(1).max(120),
}).strict();

const linhaSchema = z.object({
  accountId: z.uuid(),
  debitCents: z.number().int().nonnegative(),
  creditCents: z.number().int().nonnegative(),
}).strict().refine(
  (linha) => (linha.debitCents > 0 && linha.creditCents === 0)
    || (linha.creditCents > 0 && linha.debitCents === 0),
  { message: 'Cada linha deve ter débito ou crédito positivo, nunca ambos.' },
);

const lancamentoSchema = z.object({
  entryDate: dataIso.optional(),
  description: z.string().min(3).max(1000),
  lines: z.array(linhaSchema).min(2).max(200),
  periodId: z.uuid().optional(),
}).strict();

const acaoSchema = z.object({
  actor: z.string().min(1).max(120),
}).strict();

const itemSchema = z.object({
  sku: z.string().min(1).max(60),
  description: z.string().min(2).max(200),
  unitCostCents: z.number().int().nonnegative(),
}).strict();

const localSchema = z.object({
  code: z.string().min(1).max(60),
  description: z.string().min(2).max(200),
}).strict();

const movimentoSchema = z.object({
  itemId: z.uuid(),
  locationId: z.uuid(),
  kind: z.enum(['entry', 'exit', 'transfer']),
  quantity: z.number().int().positive(),
  destinationLocationId: z.uuid().optional(),
  note: z.string().max(500).optional(),
}).strict();

const extratoSchema = z.object({
  statementDate: dataIso,
  description: z.string().min(2).max(200),
  amountCents: z.number().int(),
  externalReference: z.string().min(1).max(120),
}).strict();

const conciliacaoSchema = z.object({
  statementLineId: z.uuid(),
  journalLineId: z.uuid(),
}).strict();

const revisaoSchema = z.object({
  actor: z.string().min(1).max(120),
  note: z.string().min(1).max(500),
}).strict();

const periodoSchema = z.object({
  code: z.string().min(1).max(60),
  startsAt: dataIso,
  endsAt: dataIso,
}).strict();

const relatorioQuery = z.object({
  periodId: z.uuid().optional(),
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
      console.error('[iavendai] erro interno não classificado', {
        traceId: request.traceId ?? '',
      });
      appError = new AppError('INTERNAL_ERROR');
    }

    return reply.code(appError.statusCode).send(
      envelopeErro(appError, request.traceId ?? ''),
    );
  });

  app.setNotFoundHandler((request, reply) => reply.code(404).send(
    envelopeErro(new AppError('NOT_FOUND'), request.traceId ?? ''),
  ));
}

export async function rotasIavendai(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM IAVENDAI' }));

  // Organização, centros de custo e departamentos ---------------------------
  app.post(`${PREFIXO}/organizations`, async (request, reply) => {
    const body = estruturaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarOrganizacao(tenantId, body));
  });

  app.get(`${PREFIXO}/organizations`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarOrganizacoes(tx, tenantId));
  });

  app.post(`${PREFIXO}/cost-centers`, async (request, reply) => {
    const body = estruturaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarCentroCusto(tenantId, body));
  });

  app.get(`${PREFIXO}/cost-centers`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarCentrosCusto(tx, tenantId));
  });

  app.post(`${PREFIXO}/departments`, async (request, reply) => {
    const body = estruturaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarDepartamento(tenantId, body));
  });

  app.get(`${PREFIXO}/departments`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarDepartamentos(tx, tenantId));
  });

  // Plano de contas ---------------------------------------------------------
  app.post(`${PREFIXO}/accounts`, async (request, reply) => {
    const body = contaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarConta(tenantId, body));
  });

  app.get(`${PREFIXO}/accounts`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarContas(tx, tenantId));
  });

  app.post(`${PREFIXO}/accounts/:id/reclassify`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = reclassificacaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reclassificarConta(tenantId, id, body);
  });

  // Lançamentos e estornos ---------------------------------------------------
  app.post(`${PREFIXO}/journal-entries`, async (request, reply) => {
    const body = lancamentoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarLancamento(tenantId, body));
  });

  app.post(`${PREFIXO}/journal-entries/:id/reverse`, async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await estornarLancamento(tenantId, id, actor));
  });

  // Inventário ---------------------------------------------------------------
  app.post(`${PREFIXO}/inventory-items`, async (request, reply) => {
    const body = itemSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarItem(tenantId, body));
  });

  app.post(`${PREFIXO}/inventory-locations`, async (request, reply) => {
    const body = localSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarLocal(tenantId, body));
  });

  app.post(`${PREFIXO}/inventory-movements`, async (request, reply) => {
    const body = movimentoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await registrarMovimento(tenantId, body));
  });

  app.get(`${PREFIXO}/inventory-balances`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarSaldos(tx, tenantId));
  });

  // Extrato e conciliação ----------------------------------------------------
  // O Core não expõe endpoint de extrato; nenhum é inventado aqui.
  app.post(`${PREFIXO}/statement-lines`, async (request, reply) => {
    const body = extratoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await registrarLinhaExtrato(tenantId, body));
  });

  app.post(`${PREFIXO}/reconciliations`, async (request, reply) => {
    const body = conciliacaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await conciliar(tenantId, body));
  });

  app.post(`${PREFIXO}/reconciliations/:id/review`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = revisaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return revisarConciliacao(tenantId, id, body);
  });

  // Períodos e fechamento ----------------------------------------------------
  app.post(`${PREFIXO}/periods`, async (request, reply) => {
    const body = periodoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarPeriodo(tenantId, body));
  });

  app.post(`${PREFIXO}/periods/:id/close`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return fecharPeriodo(tenantId, id, request.traceId);
  });

  // Relatórios derivados somente de lançamentos publicados do tenant --------
  app.get(`${PREFIXO}/reports/balance-sheet`, async (request) => {
    const { periodId } = relatorioQuery.parse(request.query);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => balanco(tx, tenantId, periodId));
  });

  app.get(`${PREFIXO}/reports/income-statement`, async (request) => {
    const { periodId } = relatorioQuery.parse(request.query);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => dre(tx, tenantId, periodId));
  });

  app.get(`${PREFIXO}/reports/cash-flow`, async (request) => {
    const { periodId } = relatorioQuery.parse(request.query);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => fluxoDeCaixa(tx, tenantId, periodId));
  });

  // COLOR STUDIO -------------------------------------------------------------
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

  // Fail-closed total: nenhuma validação de parâmetro/corpo, nenhuma chamada
  // ao Core, nenhuma gravação em executions e nenhuma mudança de status.
  app.post(`${PREFIXO}/fiscal-documents`, async () => {
    exigirHomologacao('fiscal.document_process');
  });

  app.post(`${PREFIXO}/payments/charge`, async () => {
    exigirHomologacao('payment.charge');
  });

  // Nenhuma rota de webhook de fornecedor, extrato do Core ou consulta externa.
}
