import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { disputes } from '../db/schema.js';
import { buscarCobranca } from './charges.js';
import { paraTimestamptz } from './datas.js';

export interface NovaDisputa {
  chargeId: string;
  reason: string;
  evidence: string;
  responsible: string;
  deadline: string;
}

export async function criarDisputa(
  tx: TenantDb,
  tenantId: string,
  input: NovaDisputa,
) {
  await buscarCobranca(tx, tenantId, input.chargeId);
  const [disputa] = await tx.insert(disputes).values({
    id: uuidv7(),
    tenantId,
    chargeId: input.chargeId,
    reason: input.reason.trim(),
    evidence: input.evidence.trim(),
    responsible: input.responsible.trim(),
    deadline: paraTimestamptz(input.deadline),
  }).returning();
  return disputa;
}

export async function listarDisputas(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(disputes)
    .where(eq(disputes.tenantId, tenantId))
    .orderBy(desc(disputes.createdAt));
}
