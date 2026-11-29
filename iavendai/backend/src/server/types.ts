import type { FastifyRequest } from 'fastify';
import type { IavendaiAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: IavendaiAuth;
  }
}

export function autenticacao(request: FastifyRequest): IavendaiAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
