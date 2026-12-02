import { randomUUID } from 'node:crypto';
import { TRACE_ID_PATTERN } from '@aplicom/base';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { verificarToken } from '../auth/token.js';
import { exigirHomologacao } from '../core/capacidades.js';
import { AppError } from '../errors.js';

const PUBLIC_PATHS = new Set(['/health']);
const SYNC_PATH = /^\/api\/v1\/classixmail\/email-accounts\/[^/]+\/sync$/;

export async function traceHook(request: FastifyRequest): Promise<void> {
  const cabecalho = request.headers['x-trace-id'];
  const valor = typeof cabecalho === 'string' && TRACE_ID_PATTERN.test(cabecalho)
    ? cabecalho
    : randomUUID();
  request.traceId = valor;
}

export function installMiddlewares(app: FastifyInstance): void {
  app.addHook('onRequest', traceHook);

  // D17 fail-closed: a sincronização é bloqueada antes de autenticação, corpo,
  // Core ou banco. O caminho não aceita query string para não abrir variantes.
  app.addHook('onRequest', async (request) => {
    const caminho = request.url.split('?')[0] ?? '';
    if (request.method === 'POST' && SYNC_PATH.test(caminho)) {
      exigirHomologacao('email.inbox_sync');
    }
  });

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
