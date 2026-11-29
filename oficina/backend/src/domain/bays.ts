import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import { bays } from '../db/schema.js';
import { AppError } from '../errors.js';

export async function listarBoxes(tx: TenantDb, tenantId: string) {
  return tx.select().from(bays)
    .where(eq(bays.tenantId, tenantId))
    .orderBy(desc(bays.createdAt));
}

export async function buscarBox(tx: TenantDb, tenantId: string, id: string) {
  const [box] = await tx.select().from(bays).where(and(
    eq(bays.tenantId, tenantId),
    eq(bays.id, id),
  )).limit(1);
  if (!box) throw new AppError('NOT_FOUND', 'Box não encontrada.');
  return box;
}

export async function criarBox(tenantId: string, code: string) {
  return withTenant(tenantId, async (tx) => {
    const [box] = await tx.insert(bays).values({
      id: uuidv7(), tenantId, code,
    }).returning();
    return box!;
  });
}
