import type { HttpRequest } from './http.js';
import type { ErlquestyAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: ErlquestyAuth;
  }
}

export function autenticacao(request: HttpRequest): ErlquestyAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
