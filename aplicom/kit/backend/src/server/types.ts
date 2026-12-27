import type { HttpRequest } from './http.js';
import type { AppAuth } from '../auth/guard.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: AppAuth;
  }
}

export function autenticacao(request: HttpRequest): AppAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
