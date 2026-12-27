import type { Autenticacao } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    auth?: Autenticacao;
    traceId: string;
  }
}

export {};
