import { and, eq, gt } from 'drizzle-orm';
import type { SubjectType } from '@aplicom/base';
import { adminDb } from '../../db/client.js';
import { revokedJti } from '../../db/schema.js';

export interface RevogacaoInput {
  jti: string;
  subjectType: SubjectType;
  subjectId: string;
  tenantId: string;
  expiresAt: Date;
}

/** Caminho de segurança confiável: usa a role administrativa com BYPASSRLS. */
export async function revogar(input: RevogacaoInput): Promise<void> {
  await adminDb
    .insert(revokedJti)
    .values({
      jti: input.jti,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      tenantId: input.tenantId,
      expiresAt: input.expiresAt,
    })
    .onConflictDoNothing();
}

/** Revogações valem apenas enquanto o token que originou a entrada é válido. */
export async function isRevoked(
  jti: string,
  agora: Date = new Date(),
): Promise<boolean> {
  const [row] = await adminDb
    .select({ jti: revokedJti.jti })
    .from(revokedJti)
    .where(and(
      eq(revokedJti.jti, jti),
      gt(revokedJti.expiresAt, agora),
    ))
    .limit(1);
  return Boolean(row);
}
