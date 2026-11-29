import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { catalogItems } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovoItemCatalogo {
  sku: string;
  name: string;
  amountCents: number;
  currency: string;
  available: boolean;
}

export async function criarItemCatalogo(
  tx: TenantDb,
  tenantId: string,
  input: NovoItemCatalogo,
) {
  const condicao = and(
    eq(catalogItems.tenantId, tenantId),
    eq(catalogItems.sku, input.sku),
  );

  const [existente] = await tx.select().from(catalogItems)
    .where(condicao).limit(1);
  if (existente) return existente;

  const [criado] = await tx.insert(catalogItems).values({
    id: uuidv7(),
    tenantId,
    sku: input.sku,
    name: input.name,
    amountCents: input.amountCents,
    currency: input.currency.toUpperCase(),
    available: input.available,
  }).onConflictDoNothing().returning();
  if (criado) return criado;

  const [concorrente] = await tx.select().from(catalogItems)
    .where(condicao).limit(1);
  if (!concorrente) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar o item do catálogo.');
  }
  return concorrente;
}

export async function listarItensCatalogo(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(catalogItems)
    .where(eq(catalogItems.tenantId, tenantId))
    .orderBy(desc(catalogItems.createdAt));
}

export async function alterarDisponibilidade(
  tx: TenantDb,
  tenantId: string,
  itemId: string,
  available: boolean,
) {
  const [atualizado] = await tx.update(catalogItems).set({
    available,
    updatedAt: new Date(),
  }).where(and(
    eq(catalogItems.tenantId, tenantId),
    eq(catalogItems.id, itemId),
  )).returning();
  if (!atualizado) {
    throw new AppError('NOT_FOUND', 'Item do catálogo não encontrado.');
  }
  return atualizado;
}
