import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import type { ErrorResponse } from '@aplicom/base';
import { AppError, isAppError } from '../../shared/errors.js';

/**
 * Erros do Fastify (content-type, bodyLimit etc.) são falhas do chamador:
 * nunca devem vazar como 500. Qualquer 4xx de biblioteca segue o mesmo caminho.
 */
function ehErroDoCliente(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidato = error as { code?: unknown; statusCode?: unknown };
  if (typeof candidato.code === 'string' && candidato.code.startsWith('FST_')) {
    return true;
  }
  return (
    typeof candidato.statusCode === 'number'
    && candidato.statusCode >= 400
    && candidato.statusCode < 500
  );
}

/**
 * Nenhuma mensagem de fornecedor, stack, URL ou chave sai daqui — nem no log.
 * O trace_id viaja com a resposta para auditoria sem expor detalhes internos.
 */
export function installErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    let appError: AppError;

    if (isAppError(error)) {
      appError = error;
    } else if (error instanceof ZodError) {
      appError = new AppError('INVALID_REQUEST', {
        details: {
          campos: error.issues.map((issue) => issue.path.join('.')),
        },
      });
    } else if ((error as { validation?: unknown }).validation) {
      appError = new AppError('INVALID_REQUEST');
    } else if (ehErroDoCliente(error)) {
      appError = new AppError('INVALID_REQUEST');
    } else {
      // Sem mensagem, código ou stack: o texto pode conter dado sensível.
      console.error('[aplicom] erro interno não classificado', {
        traceId: request.traceId ?? '',
      });
      appError = new AppError('INTERNAL_ERROR');
    }

    const body: ErrorResponse = {
      success: false,
      error: appError.toDetail(),
      trace_id: request.traceId ?? '',
    };

    reply.code(appError.statusCode).send(body);
  });
}
