import type {} from './http.js';
import { codigoCanonicoAplicativo, type JwtClaims, type SubjectType, type TokenScope } from '@aplicom/base';

/**
 * Formato interno normalizado do token. O contrato JWT (JwtClaims) usa
 * snake_case; os módulos de domínio usam camelCase. A conversão acontece
 * uma única vez, no hook de autenticação.
 */
export interface AuthContext {
  iss: string;
  aud: string;
  sub: string;
  jti: string;
  appId: string;
  tenantId: string;
  subjectType: SubjectType;
  scope: TokenScope;
  iat: number;
  exp: number;
}

export function fromJwtClaims(claims: JwtClaims): AuthContext {
  return {
    iss: claims.iss,
    aud: claims.aud,
    sub: claims.sub,
    jti: claims.jti,
    appId: codigoCanonicoAplicativo(claims.app_id),
    tenantId: claims.tenant_id,
    subjectType: claims.subject_type,
    scope: claims.scope,
    iat: claims.iat,
    exp: claims.exp,
  };
}

declare module './http.js' {
  interface HttpRequest {
    traceId: string;
    auth?: AuthContext;
  }
}
