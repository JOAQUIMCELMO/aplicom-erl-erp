import type { FastifyRequest } from 'fastify';
import type { ClassixpayAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: ClassixpayAuth;
  }
}

export function autenticacao(request: FastifyRequest): ClassixpayAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
