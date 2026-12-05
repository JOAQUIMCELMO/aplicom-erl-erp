import { randomUUID } from 'node:crypto';
import { TRACE_ID_PATTERN } from '@aplicom/base';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { verificarToken } from '../auth/token.js';
import { AppError } from '../errors.js';

const PUBLIC_PATHS = new Set(['/health']);

export async function traceHook(request: FastifyRequest): Promise<void> {
  const cabecalho = request.headers['x-trace-id'];
  const valor = typeof cabecalho === 'string' && TRACE_ID_PATTERN.test(cabecalho)
    ? cabecalho
    : randomUUID();
  request.traceId = valor;
}

export function installMiddlewares(app: FastifyInstance): void {
  app.addHook('onRequest', traceHook);

  // A antiga barreira local de `email.inbox_sync` foi removida: a decisão é do
  // Core/PDP. Uma capacidade `draft` devolve CAPABILITY_NOT_PUBLISHED e nenhuma
  // mensagem é gravada; o CLASSIXMAIL apenas propaga o erro.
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
