import { randomUUID } from 'node:crypto';
import { TRACE_ID_PATTERN } from '@aplicom/base';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { verificarToken } from '../auth/token.js';
import { AppError } from '../errors.js';

const PUBLIC_PATHS = new Set(['/health']);

export async function traceHook(request: FastifyRequest): Promise<void> {
  const cabecalho = request.headers['x-trace-id'];
  request.traceId = typeof cabecalho === 'string' && TRACE_ID_PATTERN.test(cabecalho)
    ? cabecalho
    : randomUUID();
}

export function installMiddlewares(app: FastifyInstance): void {
  app.addHook('onRequest', traceHook);

  app.addHook('preHandler', async (request) => {
    const caminho = request.url.split('?')[0] ?? '';
    if (PUBLIC_PATHS.has(caminho)) return;

    const header = request.headers.authorization;
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
      throw new AppError('UNAUTHORIZED');
    }
    request.auth = await verificarToken(header.slice('Bearer '.length));
  });
}

/** D2: tenant e aplicativo vêm do token; divergência no corpo é 403. */
export function exigirAuth(request: FastifyRequest) {
  if (!request.auth) throw new AppError('UNAUTHORIZED');
  return request.auth;
}

export function conferirTenant(request: FastifyRequest, tenantIdNoCorpo?: string): void {
  const auth = exigirAuth(request);
  if (tenantIdNoCorpo !== undefined && tenantIdNoCorpo !== auth.tenantId) {
    throw new AppError('TENANT_MISMATCH', undefined, { origin: 'token_e_corpo' });
  }
}
