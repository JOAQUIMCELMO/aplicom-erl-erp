import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ClinicAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceId: string;
    auth?: ClinicAuth;
  }
}

export function autenticacao(request: FastifyRequest): ClinicAuth {
  if (!request.auth) throw new Error('Contexto de autenticação ausente.');
  return request.auth;
}
