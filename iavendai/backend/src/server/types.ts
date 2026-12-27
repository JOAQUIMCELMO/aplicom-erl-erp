import type { HttpRequest } from './http.js';
import type { IavendaiAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: IavendaiAuth;
  }
}

export function autenticacao(request: HttpRequest): IavendaiAuth {
  if (!request.auth) {
    throw new Error('Contexto de autenticação ausente.');
  }
  return request.auth;
}
