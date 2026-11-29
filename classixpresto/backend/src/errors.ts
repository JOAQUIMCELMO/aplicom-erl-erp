import {
  HTTP_STATUS_BY_ERROR, MESSAGES_PT_BR, RETRYABLE, type ErrorCode, type ErrorResponse,
} from '@aplicom/base';

export type AppErrorCode = ErrorCode;

const STATUS: Record<AppErrorCode, number> = HTTP_STATUS_BY_ERROR;

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly statusCode: number;
  readonly details: Record<string, unknown> | null;

  constructor(
    code: AppErrorCode,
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

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/** Envelope normalizado: os códigos locais usam retryable = false. */
export function envelopeErro(
  erro: AppError,
  traceId: string,
): ErrorResponse {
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
