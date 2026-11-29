import {
  HTTP_STATUS_BY_ERROR, MESSAGES_PT_BR, RETRYABLE,
  type ErrorCode, type ErrorResponse,
} from '@aplicom/base';

export type CodigoErro = ErrorCode;

const STATUS: Record<CodigoErro, number> = HTTP_STATUS_BY_ERROR;

export class AppError extends Error {
  readonly code: CodigoErro;
  readonly statusCode: number;
  readonly details: Record<string, unknown> | null;

  constructor(
    code: CodigoErro,
    message?: string,
    details: Record<string, unknown> | null = null,
  ) {
    super(message ?? MESSAGES_PT_BR[code] ?? `Erro ${code}.`);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = STATUS[code];
    this.details = details;
  }
}

export function ehAppError(valor: unknown): valor is AppError {
  return valor instanceof AppError;
}

export function envelopeErro(erro: AppError, traceId: string): ErrorResponse {
  return {
    success: false,
    error: {
      code: erro.code,
      message: erro.message,
      retryable: RETRYABLE[erro.code],
      details: erro.details,
    },
    trace_id: traceId,
  };
}
