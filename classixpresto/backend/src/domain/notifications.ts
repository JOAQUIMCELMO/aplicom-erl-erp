import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { EnvioEmailResultado } from '../core/client.js';
import type { TenantDb } from '../db/client.js';
import { notifications } from '../db/schema.js';

/** Chave determinística e restrita ao tenant pelo índice único local. */
export function chaveIdempotencia(
  expenseId: string,
  decision: 'approve' | 'reject',
  actor: string,
): string {
  return `classixpresto-${expenseId}-${decision}-${actor}`;
}

export async function buscarNotificacao(
  tx: TenantDb,
  tenantId: string,
  idempotencyKey: string,
) {
  const [registro] = await tx.select().from(notifications)
    .where(and(
      eq(notifications.tenantId, tenantId),
      eq(notifications.idempotencyKey, idempotencyKey),
    ))
    .limit(1);
  return registro;
}

export async function registrarNotificacao(
  tx: TenantDb,
  tenantId: string,
  expenseId: string,
  email: string,
  envio: EnvioEmailResultado,
  idempotencyKey: string,
) {
  await tx.insert(notifications).values({
    id: uuidv7(),
    tenantId,
    expenseId,
    email,
    executionId: envio.execution_id,
    traceId: envio.trace_id,
    connectorVersion: envio.connector_version,
    idempotencyKey,
  }).onConflictDoNothing();
  return buscarNotificacao(tx, tenantId, idempotencyKey);
}
