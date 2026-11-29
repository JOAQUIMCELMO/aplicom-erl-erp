import type { FastifyRequest } from 'fastify';
import type { EntregasAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: EntregasAuth;
  }
}

export function autenticacao(request: FastifyRequest): EntregasAuth {
  if (!request.auth) throw new Error('Contexto de autenticação ausente.');
  return request.auth;
}
