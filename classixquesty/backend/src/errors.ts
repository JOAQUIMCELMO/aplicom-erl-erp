import type { ErrorCode } from '@aplicom/base';

/**
 * Erros do domínio CLASSIXQUESTY. Usamos somente códigos já existentes no
 * catálogo compartilhado — nenhum código novo é inventado fora do Core.
 */
const STATUS: Partial<Record<ErrorCode, number>> = {
  INVALID_REQUEST: 400,
  UNAUTHORIZED: 401,
  CAPABILITY_NOT_PUBLISHED: 403,
  NOT_FOUND: 404,
  IDEMPOTENCY_CONFLICT: 409,
  CONNECTOR_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly details: Record<string, unknown> | null;

  constructor(
    code: ErrorCode,
    message?: string,
    details: Record<string, unknown> | null = null,
  ) {
    super(message ?? `Erro ${code}.`);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = STATUS[code] ?? 400;
    this.details = details;
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}
