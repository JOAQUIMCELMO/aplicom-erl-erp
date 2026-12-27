import type { HttpRequest } from './http.js';
import type { ErlpayAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: ErlpayAuth;
  }
}

export function autenticacao(request: HttpRequest): ErlpayAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
