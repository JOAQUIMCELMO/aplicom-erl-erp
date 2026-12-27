import type { HttpRequest } from './http.js';
import type { ErlprestoAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: ErlprestoAuth;
  }
}

export function autenticacao(request: HttpRequest): ErlprestoAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
