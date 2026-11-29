import {
  MESSAGES_PT_BR, RETRYABLE, type ErrorResponse,
} from '@aplicom/base';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { withTenant } from '../db/client.js';
import { criarContato, listarContatos } from '../domain/contacts.js';
import {
  buscarOportunidade, concluirAtividade, criarAtividade, criarOportunidade,
  ETAPAS, historicoEtapas, listarAtividades, listarOportunidades, moverEtapa,
} from '../domain/opportunities.js';
import {
  criarProposta, enviarProposta, listarPropostas, transicionarProposta,
} from '../domain/proposals.js';
import {
  calcularComissoes, criarMeta, listarComissoes, listarMetas, previsaoReceita,
} from '../domain/reports.js';
import { ambienteVisualValido } from '../domain/paletasPersonalizadas.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import { AppError, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const idParam = z.object({ id: z.uuid() });

const contatoSchema = z.object({
  name: z.string().min(2).max(200),
  email: z.email(),
  kind: z.enum(['person', 'organization']),
});

const oportunidadeSchema = z.object({
  contactId: z.uuid(),
  title: z.string().min(2).max(200),
  amountCents: z.number().int().nonnegative(),
  stage: z.enum(ETAPAS),
  probability: z.number().int().min(0).max(100),
  ownerId: z.string().min(1).max(120),
});

const movimentoSchema = z.object({
  toStage: z.enum(ETAPAS),
  actor: z.string().min(1).max(120),
  reason: z.string().min(3).max(500),
});

const atividadeSchema = z.object({
  kind: z.enum(['call', 'meeting', 'task']),
  description: z.string().min(2).max(2000),
  dueAt: z.iso.datetime().optional(),
});

const propostaSchema = z.object({
  content: z.string().min(10).max(20_000),
});

const metaSchema = z.object({
  ownerId: z.string().min(1).max(120),
  periodStart: z.iso.date(),
  periodEnd: z.iso.date(),
  targetCents: z.number().int().nonnegative(),
});

const preferenciaVisualSchema = z.object({
  ambiente: z.string().refine(ambienteVisualValido, {
    message: 'Ambiente visual não homologado.',
  }).nullable(),
  modo: z.enum(['claro', 'escuro']),
});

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
      console.error('[rcafacil] erro interno não classificado', {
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

export async function rotasRca(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM_RCAFACIL' }));

  app.post('/api/v1/rcafacil/contacts', async (request, reply) => {
    const body = contatoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const contato = await withTenant(tenantId, (tx) => criarContato(tx, tenantId, body));
    return reply.code(201).send(contato);
  });

  app.get('/api/v1/rcafacil/contacts', async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarContatos(tx, tenantId));
  });

  app.post('/api/v1/rcafacil/opportunities', async (request, reply) => {
    const body = oportunidadeSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const oportunidade = await withTenant(
      tenantId, (tx) => criarOportunidade(tx, tenantId, body),
    );
    return reply.code(201).send(oportunidade);
  });

  app.get('/api/v1/rcafacil/opportunities', async (request) => {
    const { stage } = z.object({
      stage: z.enum(ETAPAS).optional(),
    }).parse(request.query);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarOportunidades(tx, tenantId, stage));
  });

  app.get('/api/v1/rcafacil/opportunities/:id', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => buscarOportunidade(tx, tenantId, id));
  });

  app.post('/api/v1/rcafacil/opportunities/:id/move', async (request) => {
    const { id } = idParam.parse(request.params);
    const body = movimentoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => moverEtapa(tx, tenantId, id, body),
    );
  });

  app.get('/api/v1/rcafacil/opportunities/:id/history', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => historicoEtapas(tx, tenantId, id));
  });

  app.post('/api/v1/rcafacil/opportunities/:id/activities', async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = atividadeSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const atividade = await withTenant(tenantId, (tx) => criarAtividade(
      tx, tenantId, id,
      {
        ...body,
        dueAt: body.dueAt ? new Date(body.dueAt) : undefined,
      },
    ));
    return reply.code(201).send(atividade);
  });

  app.get('/api/v1/rcafacil/opportunities/:id/activities', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarAtividades(tx, tenantId, id));
  });

  app.post('/api/v1/rcafacil/activities/:id/complete', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => concluirAtividade(tx, tenantId, id));
  });

  app.post('/api/v1/rcafacil/opportunities/:id/proposals', async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = propostaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const proposta = await withTenant(
      tenantId, (tx) => criarProposta(tx, tenantId, id, body.content),
    );
    return reply.code(201).send(proposta);
  });

  app.get('/api/v1/rcafacil/opportunities/:id/proposals', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarPropostas(tx, tenantId, id));
  });

  app.post('/api/v1/rcafacil/proposals/:id/submit', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => transicionarProposta(
      tx, tenantId, id, 'draft', 'pending_approval',
    ));
  });

  app.post('/api/v1/rcafacil/proposals/:id/approve', async (request) => {
    const { id } = idParam.parse(request.params);
    const actor = z.string().min(1).max(120).parse(
      (request.body as { actor?: unknown } | undefined)?.actor,
    );
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => transicionarProposta(
      tx, tenantId, id, 'pending_approval', 'approved', actor,
    ));
  });

  app.post('/api/v1/rcafacil/proposals/:id/reject', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => transicionarProposta(
      tx, tenantId, id, 'pending_approval', 'rejected',
    ));
  });

  app.post('/api/v1/rcafacil/proposals/:id/send', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    const envio = await enviarProposta(tenantId, id, request.traceId);
    return {
      success: true,
      execution_id: envio.execution_id,
      trace_id: envio.trace_id,
      connector_version: envio.connector_version,
    };
  });

  app.get('/api/v1/rcafacil/forecast', async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => previsaoReceita(tx, tenantId));
  });

  app.post('/api/v1/rcafacil/goals', async (request, reply) => {
    const body = metaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const meta = await withTenant(tenantId, (tx) => criarMeta(tx, tenantId, body));
    return reply.code(201).send(meta);
  });

  app.get('/api/v1/rcafacil/goals', async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarMetas(tx, tenantId));
  });

  app.post('/api/v1/rcafacil/commissions/calculate', async (request) => {
    const rateBps = z.number().int().min(0).max(10_000).parse(
      (request.body as { rateBps?: unknown } | undefined)?.rateBps,
    );
    const { tenantId } = autenticacao(request);
    const criadas = await withTenant(
      tenantId, (tx) => calcularComissoes(tx, tenantId, rateBps),
    );
    return { criadas: criadas.length, comissoes: criadas };
  });

  app.get('/api/v1/rcafacil/commissions', async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarComissoes(tx, tenantId));
  });

  app.get('/api/v1/rcafacil/visual-preferences', async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => resolverPreferenciaVisual(tx, auth));
  });

  app.put('/api/v1/rcafacil/visual-preferences', async (request) => {
    const corpo = preferenciaVisualSchema.parse(request.body);
    const auth = autenticacao(request);
    return withTenant(
      auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, corpo),
    );
  });

  app.delete('/api/v1/rcafacil/visual-preferences', async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, {
      ambiente: null, modo: 'claro',
    }));
  });
}
