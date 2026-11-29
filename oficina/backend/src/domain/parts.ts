import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import { parts } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface CriarPecaInput {
  sku: string;
  description: string;
  unitCostCents: number;
  quantityOnHand: number;
  minQuantity?: number;
}

export async function listarPecas(tx: TenantDb, tenantId: string) {
  return tx.select().from(parts)
    .where(eq(parts.tenantId, tenantId))
    .orderBy(desc(parts.createdAt));
}

export async function buscarPeca(tx: TenantDb, tenantId: string, id: string) {
  const [peca] = await tx.select().from(parts).where(and(
    eq(parts.tenantId, tenantId),
    eq(parts.id, id),
  )).limit(1);
  if (!peca) throw new AppError('NOT_FOUND', 'Peça não encontrada.');
  return peca;
}

export async function criarPeca(tenantId: string, input: CriarPecaInput) {
  return withTenant(tenantId, async (tx) => {
    const [peca] = await tx.insert(parts).values({
      id: uuidv7(),
      tenantId,
      sku: input.sku,
      description: input.description,
      unitCostCents: input.unitCostCents,
      quantityOnHand: input.quantityOnHand,
      minQuantity: input.minQuantity,
    }).returning();
    return peca!;
  });
}
