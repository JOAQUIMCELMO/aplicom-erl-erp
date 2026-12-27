import type { HttpRequest } from './http.js';
import type { ConvensAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: ConvensAuth;
  }
}

export function autenticacao(request: HttpRequest): ConvensAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
