import { randomUUID } from 'node:crypto';
import { TRACE_ID_PATTERN } from '@aplicom/base';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { verificarToken } from '../auth/token.js';
import { AppError } from '../errors.js';

const CAMINHOS_PUBLICOS = new Set(['/health']);

export async function registrarTrace(request: FastifyRequest): Promise<void> {
  const cabecalho = request.headers['x-trace-id'];
  request.traceId = typeof cabecalho === 'string' && TRACE_ID_PATTERN.test(cabecalho)
    ? cabecalho
    : randomUUID();
}

export function instalarMiddlewares(app: FastifyInstance): void {
  app.addHook('onRequest', registrarTrace);

  app.addHook('preHandler', async (request) => {
    const caminho = request.url.split('?')[0] ?? '';
    if (CAMINHOS_PUBLICOS.has(caminho)) return;

    const cabecalho = request.headers.authorization;
    if (typeof cabecalho !== 'string' || !cabecalho.startsWith('Bearer ')) {
      throw new AppError('UNAUTHORIZED');
    }
    request.auth = await verificarToken(cabecalho.slice('Bearer '.length));
  });
}

/** D2: tenant e aplicativo vêm do token; divergência no corpo é 403. */
export function exigirAuth(request: FastifyRequest) {
  if (!request.auth) throw new AppError('UNAUTHORIZED');
  return request.auth;
}

export function conferirTenant(request: FastifyRequest, tenantNoCorpo?: string): void {
  const auth = exigirAuth(request);
  if (tenantNoCorpo !== undefined && tenantNoCorpo !== auth.tenantId) {
    throw new AppError('TENANT_MISMATCH', undefined, { origem: 'token_e_corpo' });
  }
}
