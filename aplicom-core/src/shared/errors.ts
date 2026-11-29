import {
  ERROR_CODES,
  HTTP_STATUS_BY_ERROR,
  MESSAGES_PT_BR,
  RETRYABLE,
  type ErrorCode,
} from '@aplicom/base';

/**
 * Erro normalizado. Nunca carrega mensagem, URL ou chave de fornecedor.
 * A tradução para HTTP acontece somente aqui.
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly retryable: boolean;
  readonly details: Record<string, unknown> | null;

  constructor(
    code: ErrorCode,
    options: { message?: string; details?: Record<string, unknown> } = {},
  ) {
    super(options.message ?? MESSAGES_PT_BR[code]);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = HTTP_STATUS_BY_ERROR[code];
    this.retryable = RETRYABLE[code];
    this.details = options.details ?? null;
  }

  toDetail() {
    return {
      code: this.code,
      message: this.message,
      retryable: this.retryable,
      details: this.details,
    };
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export function isKnownErrorCode(value: string): value is ErrorCode {
  return (ERROR_CODES as readonly string[]).includes(value);
}
