import type { FastifyRequest } from 'fastify';
import { codigoCanonicoAplicativo } from '@aplicom/base';
import { AppError } from '../../shared/errors.js';

export function tenantIdFrom(request: FastifyRequest): string {
  if (!request.auth) throw new AppError('UNAUTHORIZED');
  return request.auth.tenantId;
}

export function appIdFrom(request: FastifyRequest): string {
  if (!request.auth) throw new AppError('UNAUTHORIZED');
  return request.auth.appId;
}

/** D2: tenant e aplicativo vêm do token; divergência no corpo é 403. */
export function assertClaimsMatch(
  body: { tenant_id?: string; application_id?: string },
  request: FastifyRequest,
): void {
  if (!request.auth) throw new AppError('UNAUTHORIZED');

  if (body.tenant_id !== undefined && body.tenant_id !== request.auth.tenantId) {
    throw new AppError('TENANT_MISMATCH', {
      details: { origin: 'token_e_corpo' },
    });
  }

  if (
    body.application_id !== undefined &&
    codigoCanonicoAplicativo(body.application_id) !== request.auth.appId
  ) {
    throw new AppError('TENANT_MISMATCH', {
      message: 'O aplicativo informado no corpo não corresponde ao token.',
      details: { origin: 'token_e_corpo' },
    });
  }
}
