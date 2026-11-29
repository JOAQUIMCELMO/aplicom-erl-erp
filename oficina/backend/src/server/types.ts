import type { FastifyRequest } from 'fastify';
import type { OficinaAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: OficinaAuth;
  }
}

export function autenticacao(request: FastifyRequest): OficinaAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
