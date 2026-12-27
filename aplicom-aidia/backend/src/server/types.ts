import type { AidiaAuth } from '../auth/token.js';

declare module './http.js' {
  interface HttpRequest {
    auth?: AidiaAuth;
    traceId: string;
  }
}

export {};
