import type { HttpRequest } from './http.js';
import type { WebnetshopAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: WebnetshopAuth;
  }
}

export function autenticacao(request: HttpRequest): WebnetshopAuth {
  if (!request.auth) throw new Error('Contexto de autenticação ausente.');
  return request.auth;
}
