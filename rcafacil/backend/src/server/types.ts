import type { HttpRequest } from './http.js';
import type { RcafacilAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: RcafacilAuth;
  }
}

export function autenticacao(request: HttpRequest): RcafacilAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
