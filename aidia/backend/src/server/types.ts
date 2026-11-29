import type { AidiaAuth } from '../auth/token.js';

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AidiaAuth;
    traceId: string;
  }
}

export {};
