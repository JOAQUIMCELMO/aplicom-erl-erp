/** O APLICOM autentica pessoas e máquinas (D1, D9, D13). */
export type SubjectType = 'user' | 'app';

/**
 * `mfa_pending` só permite /auth/logout e /auth/mfa/verify.
 * Emitido quando o login local exige segunda etapa.
 */
export type TokenScope = 'full' | 'mfa_pending';

export interface JwtClaims {
  iss: string;
  aud: string;
  sub: string;
  jti: string;
  app_id: string;
  tenant_id: string;
  subject_type: SubjectType;
  scope: TokenScope;
  iat: number;
  exp: number;
}

export interface AccessTokenClaims extends JwtClaims {
  mfa_required?: boolean;
}

export interface TokenRequest {
  grant_type: 'client_credentials';
  client_id: string;
  client_secret: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  tenant_id: string;
  mfa_code?: string;
}
