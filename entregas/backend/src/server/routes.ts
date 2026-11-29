import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigirHomologacao } from '../core/capacidades.js';
import { withTenant } from '../db/client.js';
import {
  atribuirEntrega, buscarEntrega, cancelarEntrega, concluirEntrega,
  criarEntrega, falharEntrega, listarEntregas,
} from '../domain/entregas.js';
import { criarEntregador, criarVeiculo, listarEntregadores, listarVeiculos } from '../domain/fleet.js';
import {
  criarOpcaoEntrega, criarZona, listarOpcoesEntrega, listarZonas,
} from '../domain/hierarchy.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import { relatorioEntregas, type Agrupamento } from '../domain/reports.js';
import {
  buscarRota, cancelarRota, criarRota, iniciarRota, listarRotas,
} from '../domain/rotas.js';
import { AppError, envelopeErro, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const PREFIXO = '/api/v1/entregas';
const idParam = z.object({ id: z.uuid() }).strict();
const dataIso = z.string().min(1)
  .refine((valor) => !Number.isNaN(Date.parse(valor)), {
    message: 'A data deve ser uma string ISO válida.',
  })
  .transform((valor) => new Date(valor));

// Nenhum schema aceita chave de API, token de transportadora, URL de webhook,
// credencial de rastreio, upload binário ou dado de cartão.
const zonaSchema = z.object({
  code: z.string().min(1).max(60),
  name: z.string().min(2).max(160),
  cepPrefix: z.string().regex(/^\d{1,5}$/),
  active: z.boolean().optional(),
}).strict();

const opcaoSchema = z.object({
  code: z.string().min(1).max(60),
  description: z.string().min(2).max(200),
  amountCents: z.number().int().nonnegative(),
  active: z.boolean().optional(),
}).strict();

const veiculoSchema = z.object({
  code: z.string().min(1).max(60),
  plate: z.string().min(7).max(12),
  model: z.string().max(120).optional(),
  capacityKg: z.number().int().positive(),
  active: z.boolean().optional(),
}).strict();

const entregadorSchema = z.object({
  code: z.string().min(1).max(60),
  name: z.string().min(2).max(160),
  active: z.boolean().optional(),
}).strict();

const rotaSchema = z.object({
  code: z.string().min(1).max(60),
  vehicleId: z.uuid(),
  driverId: z.uuid(),
  startsAt: dataIso,
  endsAt: dataIso,
}).strict().refine((valor) => valor.endsAt > valor.startsAt, {
  message: 'O fim da rota deve ser posterior ao início.',
});

const entregaSchema = z.object({
  idempotencyKey: z.string().min(4).max(160),
  reference: z.string().max(160).optional(),
  zoneId: z.uuid(),
  deliveryOptionId: z.uuid(),
  recipientName: z.string().min(2).max(160),
  address: z.string().min(5).max(300),
  cep: z.string().regex(/^\d{5}-?\d{3}$/),
  scheduledFrom: dataIso,
  scheduledTo: dataIso,
}).strict().refine((valor) => valor.scheduledTo >= valor.scheduledFrom, {
  message: 'A janela de entrega informada é inválida.',
});

const atribuirSchema = z.object({
  routeId: z.uuid(),
  position: z.number().int().positive(),
}).strict();

const acaoSchema = z.object({ actor: z.string().min(1).max(120) }).strict();

const conclusaoSchema = z.object({
  recipientName: z.string().min(2).max(160),
  note: z.string().max(500).optional(),
  reference: z.string().min(1).max(160),
  actor: z.string().min(1).max(120),
}).strict();

const falhaSchema = z.object({
  actor: z.string().min(1).max(120),
  reason: z.string().min(2).max(500),
}).strict();

const relatorioQuery = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  groupBy: z.enum(['status', 'zone', 'day']),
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
      console.error('[entregas] erro interno não classificado', {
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

export async function rotasEntregas(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM ENTREGAS' }));

  // Cobertura local -----------------------------------------------------------
  app.post(`${PREFIXO}/zones`, async (request, reply) => {
    const body = zonaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarZona(tenantId, body));
  });
  app.get(`${PREFIXO}/zones`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarZonas(tenantId);
  });

  app.post(`${PREFIXO}/delivery-options`, async (request, reply) => {
    const body = opcaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarOpcaoEntrega(tenantId, body));
  });
  app.get(`${PREFIXO}/delivery-options`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarOpcoesEntrega(tenantId);
  });

  // Frota ---------------------------------------------------------------------
  app.post(`${PREFIXO}/vehicles`, async (request, reply) => {
    const body = veiculoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarVeiculo(tenantId, body));
  });
  app.get(`${PREFIXO}/vehicles`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarVeiculos(tenantId);
  });

  app.post(`${PREFIXO}/drivers`, async (request, reply) => {
    const body = entregadorSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarEntregador(tenantId, body));
  });
  app.get(`${PREFIXO}/drivers`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarEntregadores(tenantId);
  });

  // Rotas ---------------------------------------------------------------------
  app.post(`${PREFIXO}/routes`, async (request, reply) => {
    const body = rotaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarRota(tenantId, body));
  });
  app.get(`${PREFIXO}/routes`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarRotas(tenantId);
  });
  app.get(`${PREFIXO}/routes/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return buscarRota(tenantId, id);
  });
  app.post(`${PREFIXO}/routes/:id/start`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    const resultado = await iniciarRota(tenantId, id, request.traceId);
    return {
      ...resultado.rota,
      replay: resultado.replay,
    };
  });
  app.post(`${PREFIXO}/routes/:id/cancel`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return cancelarRota(tenantId, id, actor);
  });

  // Entregas ------------------------------------------------------------------
  app.post(`${PREFIXO}/deliveries`, async (request, reply) => {
    const body = entregaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const resultado = await criarEntrega(tenantId, body);
    return reply.code(resultado.replay ? 200 : 201).send(resultado.entrega);
  });
  app.get(`${PREFIXO}/deliveries`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarEntregas(tenantId);
  });
  app.get(`${PREFIXO}/deliveries/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return buscarEntrega(tenantId, id);
  });
  app.post(`${PREFIXO}/deliveries/:id/assign`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = atribuirSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return atribuirEntrega(tenantId, id, body);
  });
  app.post(`${PREFIXO}/deliveries/:id/cancel`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return cancelarEntrega(tenantId, id, actor);
  });
  app.post(`${PREFIXO}/deliveries/:id/complete`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = conclusaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const resultado = await concluirEntrega(tenantId, id, body, request.traceId);
    return { ...resultado.entrega, replay: resultado.replay };
  });
  app.post(`${PREFIXO}/deliveries/:id/fail`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = falhaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return falharEntrega(tenantId, id, body.actor, body.reason);
  });

  // Relatório derivado das entregas do tenant ---------------------------------
  app.get(`${PREFIXO}/reports/deliveries`, async (request) => {
    const { from, to, groupBy } = relatorioQuery.parse(request.query);
    const inicio = new Date(from);
    const fim = new Date(to);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || fim <= inicio) {
      throw new AppError('INVALID_REQUEST', 'Informe um intervalo válido para o relatório.');
    }
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => relatorioEntregas(
      tx, tenantId, inicio, fim, groupBy as Agrupamento,
    ));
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

  // Fail-closed total: nenhuma leitura de corpo, chamada ao Core, gravação em
  // executions ou mudança de estado. Nem mesmo payload com credenciais falsas.
  app.post(`${PREFIXO}/shipping/quotes`, async () => {
    exigirHomologacao('shipping.quote');
  });
  app.post(`${PREFIXO}/tracking/queries`, async () => {
    exigirHomologacao('tracking.query');
  });

  // Nenhuma rota de webhook de transportadora ou consulta externa é registrada.
}
