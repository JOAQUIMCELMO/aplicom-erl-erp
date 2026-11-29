import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigirHomologacao } from '../core/capacidades.js';
import { withTenant } from '../db/client.js';
import { criarBox, listarBoxes } from '../domain/bays.js';
import { criarPeca, listarPecas } from '../domain/parts.js';
import {
  adicionarItem, aprovarOrcamento, buscarOrdem, concluirOrdem, criarAgendamento,
  criarOrdem, fecharOrdem, gerarOrcamento, iniciarOrdem, listarEventos,
  listarNotificacoes, listarOrdens, registrarInspencao, visualizarOrdem,
} from '../domain/service-orders.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import {
  buscarVeiculo, converterPlaca, criarVeiculo, listarPlacas, listarVeiculos, trocarPlaca,
} from '../domain/vehicles.js';
import { AppError, envelopeErro, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const PREFIXO = '/api/v1/oficina';
const idParam = z.object({ id: z.uuid() }).strict();
const dataIso = z.string().min(1)
  .refine((valor) => !Number.isNaN(Date.parse(valor)), {
    message: 'A data deve ser uma string ISO válida.',
  })
  .transform((valor) => new Date(valor));

// Nenhum schema abaixo aceita credencial de placa/frota/fornecedor, token
// fiscal, token bancário, chave de API, cartão ou webhook: todos são fechados.
const veiculoSchema = z.object({
  customerName: z.string().min(2).max(120),
  customerEmail: z.email(),
  make: z.string().min(2).max(60),
  model: z.string().min(2).max(60),
  modelYear: z.number().int().min(1900).max(2100).optional(),
  plate: z.string().min(7).max(12),
}).strict();

const placaSchema = z.object({
  plate: z.string().min(7).max(12),
  validFrom: dataIso.optional(),
}).strict();

const acaoSchema = z.object({
  actor: z.string().min(1).max(120),
}).strict();

const pecaSchema = z.object({
  sku: z.string().min(2).max(60),
  description: z.string().min(2).max(200),
  unitCostCents: z.number().int().nonnegative(),
  quantityOnHand: z.number().int().nonnegative(),
  minQuantity: z.number().int().nonnegative().optional(),
}).strict();

const boxSchema = z.object({
  code: z.string().min(1).max(60),
}).strict();

const ordemSchema = z.object({
  vehicleId: z.uuid(),
  diagnostic: z.string().min(3).max(1000),
  entryAt: dataIso.optional(),
  customerEmail: z.email().optional(),
}).strict();

const itemSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('part'),
    partId: z.uuid(),
    quantity: z.number().int().positive(),
  }).strict(),
  z.object({
    kind: z.literal('labor'),
    description: z.string().min(2).max(200),
    quantity: z.number().int().positive(),
    unitPriceCents: z.number().int().nonnegative(),
  }).strict(),
]);

const aprovacaoSchema = z.object({
  actor: z.string().min(1).max(120),
  approvalRecord: z.string().min(5).max(200),
}).strict();

const agendamentoSchema = z.object({
  bayId: z.uuid(),
  team: z.string().min(2).max(120),
  startsAt: dataIso,
  endsAt: dataIso,
}).strict();

const checklistItemSchema = z.object({
  item: z.string().min(1).max(120),
  ok: z.boolean(),
  observacao: z.string().max(500).optional(),
}).strict();

const inspecaoSchema = z.object({
  phase: z.enum(['entry', 'exit']),
  checklist: z.array(checklistItemSchema).min(1).max(50),
  // Chaves externas opacas: texto, nunca URL, upload ou conteúdo de imagem.
  photoKeys: z.array(
    z.string().min(1).max(255).refine(
      (chave) => !/^https?:\/\//i.test(chave),
      { message: 'Use uma chave opaca, não uma URL.' },
    ),
  ).max(50),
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
      console.error('[oficina] erro interno não classificado', {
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

export async function rotasOficina(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM OFICINA' }));

  // Veículos e placas -------------------------------------------------------
  app.post(`${PREFIXO}/vehicles`, async (request, reply) => {
    const body = veiculoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarVeiculo(tenantId, body));
  });

  app.get(`${PREFIXO}/vehicles`, async (request) => {
    const { plate } = z.object({ plate: z.string().min(1).optional() })
      .strict().parse(request.query);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarVeiculos(tx, tenantId, plate));
  });

  app.get(`${PREFIXO}/vehicles/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => buscarVeiculo(tx, tenantId, id));
  });

  app.get(`${PREFIXO}/vehicles/:id/plates`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, async (tx) => {
      await buscarVeiculo(tx, tenantId, id);
      return listarPlacas(tx, tenantId, id);
    });
  });

  app.post(`${PREFIXO}/vehicles/:id/plates`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = placaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return trocarPlaca(tenantId, id, {
      plate: body.plate,
      ...(body.validFrom ? { validFrom: body.validFrom } : {}),
    });
  });

  app.post(`${PREFIXO}/vehicles/:id/convert-plate`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return converterPlaca(tenantId, id, actor);
  });

  // Fail-closed total: nenhuma validação de parâmetro/corpo, nenhuma chamada
  // ao Core, nenhuma gravação em executions e nenhuma mudança de status.
  app.post(`${PREFIXO}/vehicles/:id/data-query`, async () => {
    exigirHomologacao('vehicle.data_query');
  });

  // Peças e boxes -----------------------------------------------------------
  app.post(`${PREFIXO}/parts`, async (request, reply) => {
    const body = pecaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarPeca(tenantId, body));
  });

  app.get(`${PREFIXO}/parts`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarPecas(tx, tenantId));
  });

  app.post(`${PREFIXO}/bays`, async (request, reply) => {
    const { code } = boxSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarBox(tenantId, code));
  });

  app.get(`${PREFIXO}/bays`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarBoxes(tx, tenantId));
  });

  // Ordens de serviço -------------------------------------------------------
  app.post(`${PREFIXO}/service-orders`, async (request, reply) => {
    const body = ordemSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarOrdem(tenantId, body));
  });

  app.get(`${PREFIXO}/service-orders`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarOrdens(tx, tenantId));
  });

  app.get(`${PREFIXO}/service-orders/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return visualizarOrdem(tenantId, id);
  });

  app.get(`${PREFIXO}/service-orders/:id/events`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarEventos(tx, tenantId, id));
  });

  app.get(`${PREFIXO}/service-orders/:id/notifications`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, async (tx) => {
      await buscarOrdem(tx, tenantId, id);
      return listarNotificacoes(tx, tenantId, id);
    });
  });

  app.post(`${PREFIXO}/service-orders/:id/items`, async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = itemSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await adicionarItem(tenantId, id, body));
  });

  app.post(`${PREFIXO}/service-orders/:id/budget`, async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await gerarOrcamento(tenantId, id));
  });

  app.post(`${PREFIXO}/budgets/:id/approve`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = aprovacaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return aprovarOrcamento(tenantId, id, body);
  });

  app.post(`${PREFIXO}/service-orders/:id/appointments`, async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = agendamentoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarAgendamento(tenantId, id, body));
  });

  app.post(`${PREFIXO}/service-orders/:id/start`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return iniciarOrdem(tenantId, id);
  });

  app.post(`${PREFIXO}/service-orders/:id/inspections`, async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = inspecaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await registrarInspencao(tenantId, id, body));
  });

  app.post(`${PREFIXO}/service-orders/:id/complete`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return concluirOrdem(tenantId, id, request.traceId);
  });

  app.post(`${PREFIXO}/service-orders/:id/close`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return fecharOrdem(tenantId, id);
  });

  // Fail-closed total, antes de qualquer validação de corpo ou parâmetro.
  app.post(`${PREFIXO}/service-orders/:id/invoice`, async () => {
    exigirHomologacao('fiscal.document_process');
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

  // Nenhuma rota de webhook de fornecedor nem consulta externa de placa existe.
}
