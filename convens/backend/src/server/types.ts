import type { FastifyRequest } from 'fastify';
import type { ConvensAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: ConvensAuth;
  }
}

export function autenticacao(request: FastifyRequest): ConvensAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
