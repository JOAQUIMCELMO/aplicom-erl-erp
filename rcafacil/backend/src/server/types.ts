import type { FastifyRequest } from 'fastify';
import type { RcafacilAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: RcafacilAuth;
  }
}

export function autenticacao(request: FastifyRequest): RcafacilAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
