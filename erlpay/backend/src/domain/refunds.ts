import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { refunds } from '../db/schema.js';
import { AppError } from '../errors.js';
import { buscarCobranca } from './charges.js';

export interface NovoReembolso {
  chargeId: string;
  amountCents: number;
  actor: string;
  reason: string;
}

export async function criarReembolso(
  tx: TenantDb,
  tenantId: string,
  input: NovoReembolso,
) {
  const cobranca = await buscarCobranca(tx, tenantId, input.chargeId);
  if (input.amountCents > cobranca.amountCents) {
    throw new AppError(
      'INVALID_REQUEST',
      'O valor do reembolso não pode ser maior que o valor da cobrança.',
    );
  }

  const [reembolso] = await tx.insert(refunds).values({
    id: uuidv7(),
    tenantId,
    chargeId: input.chargeId,
    amountCents: input.amountCents,
    actor: input.actor.trim(),
    reason: input.reason.trim(),
    status: 'pending_homologacao',
  }).returning();
  return reembolso;
}

export async function listarReembolsos(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(refunds)
    .where(eq(refunds.tenantId, tenantId))
    .orderBy(desc(refunds.createdAt));
}
