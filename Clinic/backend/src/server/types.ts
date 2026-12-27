import type { HttpApp, HttpRequest } from './http.js';
import type { ClinicAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: ClinicAuth;
  }
}

export function autenticacao(request: HttpRequest): ClinicAuth {
  if (!request.auth) throw new Error('Contexto de autenticação ausente.');
  return request.auth;
}
