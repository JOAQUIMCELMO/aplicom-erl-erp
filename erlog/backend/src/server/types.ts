import type { HttpRequest } from './http.js';
import type { ErlogAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: ErlogAuth;
  }
}

export function autenticacao(request: HttpRequest): ErlogAuth {
  if (!request.auth) throw new Error('Contexto de autenticação ausente.');
  return request.auth;
}
