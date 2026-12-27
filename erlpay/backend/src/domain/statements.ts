import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { statements } from '../db/schema.js';
import { buscarCobranca } from './charges.js';
import { paraTimestamptz } from './datas.js';

export interface NovoExtrato {
  chargeId: string;
  externalId: string;
  amountCents: number;
  currency: string;
  occurredAt: string;
}

export async function criarExtrato(
  tx: TenantDb,
  tenantId: string,
  input: NovoExtrato,
) {
  await buscarCobranca(tx, tenantId, input.chargeId);
  const condicao = and(
    eq(statements.tenantId, tenantId),
    eq(statements.externalId, input.externalId),
  );
  const [existente] = await tx.select().from(statements).where(condicao).limit(1);
  if (existente) return existente;

  const [criado] = await tx.insert(statements).values({
    id: uuidv7(),
    tenantId,
    chargeId: input.chargeId,
    externalId: input.externalId,
    amountCents: input.amountCents,
    currency: input.currency,
    occurredAt: paraTimestamptz(input.occurredAt),
  }).onConflictDoNothing().returning();
  if (criado) return criado;

  const [concorrente] = await tx.select().from(statements).where(condicao).limit(1);
  return concorrente;
}

export async function listarExtratos(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(statements)
    .where(eq(statements.tenantId, tenantId))
    .orderBy(desc(statements.createdAt));
}
