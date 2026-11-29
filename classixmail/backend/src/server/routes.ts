import {
  MESSAGES_PT_BR, RETRYABLE, type ErrorResponse,
} from '@aplicom/base';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { withTenant } from '../db/client.js';
import {
  agendarCampanha, buscarCampanha, criarCampanha, enviarCampanha,
  listarCampanhas, listarDestinatarios, listarEnvios, marcarOptOut,
} from '../domain/campaigns.js';
import {
  criarDominio, listarDominios, verificarDominio,
} from '../domain/domains.js';
import {
  criarCaixa, listarCaixas,
} from '../domain/mailboxes.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import {
  aprovarTemplate, criarTemplate, listarTemplates,
} from '../domain/templates.js';
import { AppError, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const idParam = z.object({ id: z.uuid() });

const caixaSchema = z.object({
  name: z.string().min(2).max(200),
  address: z.email(),
});

const dominioSchema = z.object({
  domain: z.string().min(3).max(253),
});

const verificacaoSchema = z.object({
  actor: z.string().min(1).max(120),
  evidence: z.string().min(3).max(2000),
});

const templateSchema = z.object({
  name: z.string().min(2).max(200),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(20_000),
});

const aprovacaoSchema = z.object({
  actor: z.string().min(1).max(120),
});

const campanhaSchema = z.object({
  name: z.string().min(2).max(200),
  mailboxId: z.uuid(),
  domainId: z.uuid(),
  templateId: z.uuid(),
  recipients: z.array(z.email()).min(1).max(1000),
});

const destinatariosQuery = z.object({
  campaignId: z.uuid(),
});

const preferenciaVisualSchema = z.object({
  ambiente: z.string()
    .regex(/^APC-COLOR-(00[1-9]|0[1-4][0-9]|050)$/)
    .nullable(),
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
      console.error('[classixmail] erro interno não classificado', {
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

export async function rotasClassixmail(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM_CLASSIXMAIL' }));

  app.post('/api/v1/classixmail/mailboxes', async (request, reply) => {
    const body = caixaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const caixa = await withTenant(
      tenantId, (tx) => criarCaixa(tx, tenantId, body),
    );
    return reply.code(201).send(caixa);
  });

  app.get('/api/v1/classixmail/mailboxes', async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarCaixas(tx, tenantId));
  });

  app.post('/api/v1/classixmail/domains', async (request, reply) => {
    const body = dominioSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const dominio = await withTenant(
      tenantId, (tx) => criarDominio(tx, tenantId, body),
    );
    return reply.code(201).send(dominio);
  });

  app.post('/api/v1/classixmail/domains/:id/verify', async (request) => {
    const { id } = idParam.parse(request.params);
    const body = verificacaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => verificarDominio(tx, tenantId, id, body),
    );
  });

  app.get('/api/v1/classixmail/domains', async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarDominios(tx, tenantId));
  });

  app.post('/api/v1/classixmail/templates', async (request, reply) => {
    const body = templateSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const template = await withTenant(
      tenantId, (tx) => criarTemplate(tx, tenantId, body),
    );
    return reply.code(201).send(template);
  });

  app.post('/api/v1/classixmail/templates/:id/approve', async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = aprovacaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => aprovarTemplate(tx, tenantId, id, actor),
    );
  });

  app.get('/api/v1/classixmail/templates', async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarTemplates(tx, tenantId));
  });

  app.post('/api/v1/classixmail/campaigns', async (request, reply) => {
    const body = campanhaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const campanha = await withTenant(
      tenantId, (tx) => criarCampanha(tx, tenantId, body),
    );
    return reply.code(201).send(campanha);
  });

  app.post('/api/v1/classixmail/campaigns/:id/schedule', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => agendarCampanha(tx, tenantId, id),
    );
  });

  app.post('/api/v1/classixmail/campaigns/:id/send', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return enviarCampanha(tenantId, id, request.traceId);
  });

  app.get('/api/v1/classixmail/campaigns', async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarCampanhas(tx, tenantId));
  });

  app.get('/api/v1/classixmail/campaigns/:id', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => buscarCampanha(tx, tenantId, id));
  });

  app.get('/api/v1/classixmail/campaigns/:id/sends', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarEnvios(tx, tenantId, id));
  });

  app.post('/api/v1/classixmail/recipients/:id/opt-out', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => marcarOptOut(tx, tenantId, id),
    );
  });

  app.get('/api/v1/classixmail/recipients', async (request) => {
    const { campaignId } = destinatariosQuery.parse(request.query);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => listarDestinatarios(tx, tenantId, campaignId),
    );
  });

  app.get('/api/v1/classixmail/visual-preferences', async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => resolverPreferenciaVisual(tx, auth));
  });

  app.put('/api/v1/classixmail/visual-preferences', async (request) => {
    const corpo = preferenciaVisualSchema.parse(request.body);
    const auth = autenticacao(request);
    return withTenant(
      auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, corpo),
    );
  });

  app.delete('/api/v1/classixmail/visual-preferences', async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, {
      ambiente: null, modo: 'claro',
    }));
  });
}
