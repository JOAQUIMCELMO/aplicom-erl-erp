import type { FastifyRequest } from 'fastify';
import { verifyAccessToken } from '../../modules/auth/token.service.js';
import { isRevoked } from '../../modules/auth/revocation.service.js';
import { AppError } from '../../shared/errors.js';
import { fromJwtClaims } from '../types.js';

const PUBLIC_PATHS = new Set([
  '/health',
  '/api/v1/health',
  '/api/v1/auth/token',
  '/api/v1/auth/login',
  '/.well-known/jwks.json',
]);

const MFA_ALLOWED_PATHS = new Set([
  '/api/v1/auth/logout',
  '/api/v1/auth/mfa/verify',
]);

/** O próprio APLICOM autentica pessoas e máquinas (D1, D9). */
export async function authHook(request: FastifyRequest): Promise<void> {
  const path = request.url.split('?')[0] ?? '';
  if (PUBLIC_PATHS.has(path)) return;

  const header = request.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    throw new AppError('UNAUTHORIZED');
  }

  const claims = verifyAccessToken(header.slice('Bearer '.length));

  if (await isRevoked(claims.jti)) {
    throw new AppError('UNAUTHORIZED');
  }

  request.auth = fromJwtClaims(claims);

  if (claims.scope === 'mfa_pending' && !MFA_ALLOWED_PATHS.has(path)) {
    throw new AppError('MFA_REQUIRED');
  }
}
