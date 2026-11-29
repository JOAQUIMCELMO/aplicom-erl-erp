import type { ErrorCode } from '../contratos/errors/codes.js';
import type { SubjectType, TokenScope } from '../contratos/auth/jwt-claims.js';

/** UM-002: o tenant do corpo, quando informado, tem de ser o tenant do token. */
export function mesmoTenant(tenantToken: string, tenantInformado?: string | null): boolean {
  if (tenantInformado === undefined || tenantInformado === null) return true;
  return tenantToken === tenantInformado;
}

export interface AvaliacaoTenant {
  aprovado: boolean;
  code?: ErrorCode;
}

/**
 * Nunca confia no tenant informado pelo chamador sem comparar com o token.
 * Ausência é aceita; divergência é negada com `TENANT_MISMATCH`.
 */
export function avaliarTenant(tenantToken: string, tenantInformado?: string | null): AvaliacaoTenant {
  return mesmoTenant(tenantToken, tenantInformado)
    ? { aprovado: true }
    : { aprovado: false, code: 'TENANT_MISMATCH' };
}

/** UM-019 (M19): token `mfa_pending` não autoriza execução de capacidade. */
export function scopePermiteExecucao(scope: TokenScope): boolean {
  return scope === 'full';
}

/** UM-001/UM-009: pessoas e máquinas são autenticadas pelo APLICOM. */
export function subjectsAceitos(): readonly SubjectType[] {
  return ['user', 'app'] as const;
}
