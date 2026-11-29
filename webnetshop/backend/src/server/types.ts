import type { FastifyRequest } from 'fastify';
import type { WebnetshopAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: WebnetshopAuth;
  }
}

export function autenticacao(request: FastifyRequest): WebnetshopAuth {
  if (!request.auth) throw new Error('Contexto de autenticação ausente.');
  return request.auth;
}
