import type { HttpRequest } from './http.js';
import type { OficinaAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: OficinaAuth;
  }
}

export function autenticacao(request: HttpRequest): OficinaAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
