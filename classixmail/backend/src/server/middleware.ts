import { randomUUID } from 'node:crypto';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import rateLimit from 'fastify-rate-limit';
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
  app.register(helmet, {
    contentSecurityPolicy: false, // Desabilitado por enquanto — substituir por policy própria
  });
  app.register(cors, {
    origin: true, // Permitir origens configuradas via env; ajustar em produção
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });
  app.register(rateLimit, {
    max: 100, // 100 requests por janela de 1 minuto por IP/tenant
    timeWindow: '1 minute',
    overrideMode: 'fastify',
  });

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
