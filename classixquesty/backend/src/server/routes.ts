import {
  MESSAGES_PT_BR, RETRYABLE, type ErrorResponse,
} from '@aplicom/base';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigirHomologacao } from '../core/capacidades.js';
import { withTenant } from '../db/client.js';
import {
  adicionarPergunta, buscarFormularioView, criarFormulario, fecharFormulario,
  listarEventosFormulario, listarFormularios, listarPerguntas,
  publicarFormulario,
} from '../domain/forms.js';
import { convidarParticipante } from '../domain/invitations.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import {
  anonimizarResposta, excluirResposta, gerarRelatorio, listarRespostas,
  submeterResposta,
} from '../domain/responses.js';
import { AppError, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const PREFIXO = '/api/v1/classixquesty';
const idParam = z.object({ id: z.uuid() }).strict();
const acaoSchema = z.object({ actor: z.string().min(1).max(120) }).strict();

// Nenhum schema abaixo aceita token de API, credencial de provedor, chave de
// assinatura, webhook ou dado de cartão.
const formularioSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(2000).optional(),
  anonymous: z.boolean(),
  consentRequired: z.boolean(),
  closesAt: z.string().min(1)
    .refine((valor) => !Number.isNaN(Date.parse(valor)), {
      message: 'closesAt deve ser uma data ISO válida.',
    })
    .transform((valor) => new Date(valor)),
}).strict();

const perguntaSchema = z.object({
  key: z.string().min(2).max(60),
  label: z.string().min(2).max(200),
  type: z.enum(['text', 'single_choice', 'multiple_choice', 'scale']),
  required: z.boolean(),
  options: z.array(z.string().min(1).max(200)).max(50).optional(),
  position: z.number().int().nonnegative().optional(),
}).strict();

const conviteSchema = z.object({
  email: z.email(),
  message: z.string().max(4000).optional(),
}).strict();

const respostaSchema = z.object({
  participantKey: z.string().min(3).max(120),
  consent: z.boolean(),
  answers: z.array(z.object({
    key: z.string().min(1).max(60),
    value: z.union([
      z.string().max(4000),
      z.number().finite(),
      z.array(z.string().max(4000)).max(50),
    ]),
  }).strict()).min(1).max(200),
  origin: z.string().max(120).optional(),
}).strict();

const exclusaoSchema = z.object({
  actor: z.string().min(1).max(120),
  policy: z.enum(['delete', 'anonymize']),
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
      console.error('[classixquesty] erro interno não classificado', {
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

export async function rotasClassixQuesty(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM_CLASSIXQUESTY' }));

  // Formulários -------------------------------------------------------------
  app.post(`${PREFIXO}/forms`, async (request, reply) => {
    const body = formularioSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const form = await withTenant(
      tenantId, (tx) => criarFormulario(tx, tenantId, body),
    );
    return reply.code(201).send(form);
  });

  app.get(`${PREFIXO}/forms`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarFormularios(tx, tenantId));
  });

  app.get(`${PREFIXO}/forms/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => buscarFormularioView(tx, tenantId, id));
  });

  app.post(`${PREFIXO}/forms/:id/questions`, async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = perguntaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const pergunta = await withTenant(tenantId, (tx) => adicionarPergunta(
      tx, tenantId, id, body,
    ));
    return reply.code(201).send(pergunta);
  });

  app.get(`${PREFIXO}/forms/:id/questions`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarPerguntas(tx, tenantId, id));
  });

  app.post(`${PREFIXO}/forms/:id/publish`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => publicarFormulario(
      tx, tenantId, id, actor,
    ));
  });

  app.post(`${PREFIXO}/forms/:id/close`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => fecharFormulario(
      tx, tenantId, id, actor,
    ));
  });

  // Convite: única capacidade executada de verdade (email.send via Core).
  app.post(`${PREFIXO}/forms/:id/invite`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { email, message } = conviteSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return convidarParticipante(
      tenantId, id, email, message, request.traceId,
    );
  });

  // D17: survey.create e notification.push estão a homologar. As rotas não
  // validam corpo, não chamam o Core, não gravam execução e não alteram status.
  app.post(`${PREFIXO}/forms/:id/publish-external`, async () => {
    exigirHomologacao('survey.create');
  });

  app.post(`${PREFIXO}/forms/:id/remind`, async () => {
    exigirHomologacao('notification.push');
  });

  // Respostas ---------------------------------------------------------------
  app.post(`${PREFIXO}/forms/:id/responses`, async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = respostaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const resposta = await withTenant(tenantId, (tx) => submeterResposta(
      tx, tenantId, id, body,
    ));
    return reply.code(201).send(resposta);
  });

  app.get(`${PREFIXO}/forms/:id/responses`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarRespostas(tx, tenantId, id));
  });

  app.post(`${PREFIXO}/responses/:id/anonymize`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => anonimizarResposta(
      tx, tenantId, id, actor,
    ));
  });

  app.post(`${PREFIXO}/responses/:id/exclude`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = exclusaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => excluirResposta(
      tx, tenantId, id, body.actor, body.policy,
    ));
  });

  app.get(`${PREFIXO}/forms/:id/report`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => gerarRelatorio(tx, tenantId, id));
  });

  app.get(`${PREFIXO}/forms/:id/events`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarEventosFormulario(
      tx, tenantId, id,
    ));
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
  // nenhuma capacidade de pesquisa/notificação a homologar é executada.
}
