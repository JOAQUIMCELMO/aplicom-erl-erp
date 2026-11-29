import type { FastifyRequest } from 'fastify';
import type { ClassixQuestyAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: ClassixQuestyAuth;
  }
}

export function autenticacao(request: FastifyRequest): ClassixQuestyAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
