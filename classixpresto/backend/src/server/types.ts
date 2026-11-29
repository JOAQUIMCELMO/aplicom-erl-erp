import type { FastifyRequest } from 'fastify';
import type { ClassixPrestoAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: ClassixPrestoAuth;
  }
}

export function autenticacao(request: FastifyRequest): ClassixPrestoAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
