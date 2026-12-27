import type { HttpRequest } from './http.js';
import type { ErlmailAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: ErlmailAuth;
  }
}

export function autenticacao(request: HttpRequest): ErlmailAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
