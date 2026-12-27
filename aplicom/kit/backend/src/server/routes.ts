import {
  MESSAGES_PT_BR, RETRYABLE, type ErrorResponse,
} from '@aplicom/base';
import type { HttpApp } from './http.js';
import { z } from 'zod';
import { enviarEmail } from '../core/client.js';
import { withTenant } from '../db/client.js';
import { criarRegistro, listarRegistros } from '../domain/service.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { AppError, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const PREFIXO = '__PREFIXO__';
const registroSchema = z.object({
  titulo: z.string().min(2).max(120),
  idempotencyKey: z.string().min(16).max(128),
}).strict();

function erroDoCliente(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidato = error as { statusCode?: unknown };
  return (
    typeof candidato.statusCode === 'number'
    && candidato.statusCode >= 400
    && candidato.statusCode < 500
  );
}

export function installErrorHandler(app: HttpApp): void {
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
      console.error('[__SLUG__] erro interno não classificado', {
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

export async function rotasApp(app: HttpApp): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: '__CODIGO__' }));

  app.post(`${PREFIXO}/registros`, async (request, reply) => {
    const body = registroSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const registro = await withTenant(
      tenantId, (tx) => criarRegistro(tx, tenantId, body),
    );
    return reply.code(201).send(registro);
  });

  app.get(`${PREFIXO}/registros`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarRegistros(tx, tenantId));
  });

  // Exemplo de efeito externo via Core; a falha de publicação reverte o
  // outbox e propaga erro sem alterar a transição de domínio.
  app.post(`${PREFIXO}/registros/:id/notificar-email`, async (request) => {
    const body = z.object({
      recipient: z.email(),
      subject: z.string().min(1).max(200),
      message: z.string().min(1).max(4096),
    }).strict().parse(request.body);
    const { tenantId } = autenticacao(request);
    return publicarEmailComOutbox({
      tenantId,
      aggregateType: 'registro',
      aggregateId: String(request.params.id ?? ''),
      recipient: body.recipient,
      subject: body.subject,
      message: body.message,
      traceId: request.traceId,
    }, enviarEmail);
  });
}
