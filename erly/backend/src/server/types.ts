import type { Autenticacao } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    auth?: Autenticacao;
    traceId: string;
  }
}

export {};
