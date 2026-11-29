import { and, eq } from 'drizzle-orm';
import type { ExecuteResponse } from '@aplicom/base';
import type { TenantTransaction } from '../../db/tenant-transaction.js';
import { idempotencyRecords } from '../../db/schema.js';

type Tx = TenantTransaction;

/** A regra de idempotência é universal (UM-018). */
export { stableStringify, hashRequest } from '@aplicom/base';

export async function buscarIdempotencia(
  tx: Tx,
  input: { tenantId: string; appId: string; key: string },
) {
  const [row] = await tx
    .select()
    .from(idempotencyRecords)
    .where(
      and(
        eq(idempotencyRecords.tenantId, input.tenantId),
        eq(idempotencyRecords.appId, input.appId),
        eq(idempotencyRecords.idempotencyKey, input.key),
      ),
    )
    .limit(1);
  return row;
}

export async function salvarIdempotencia(
  tx: Tx,
  input: {
    id: string;
    tenantId: string;
    appId: string;
    key: string;
    executionId: string;
    requestHash: string;
    response: ExecuteResponse;
    expiresAt: Date;
  },
) {
  await tx.insert(idempotencyRecords).values({
    id: input.id,
    tenantId: input.tenantId,
    appId: input.appId,
    idempotencyKey: input.key,
    executionId: input.executionId,
    requestHash: input.requestHash,
    responseSnapshot: input.response as unknown as Record<string, unknown>,
    expiresAt: input.expiresAt,
  });
}
