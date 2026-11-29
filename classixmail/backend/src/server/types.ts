import type { FastifyRequest } from 'fastify';
import type { ClassixmailAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: ClassixmailAuth;
  }
}

export function autenticacao(request: FastifyRequest): ClassixmailAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
