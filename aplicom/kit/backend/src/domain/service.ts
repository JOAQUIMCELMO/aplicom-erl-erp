import { and, desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { TenantDb } from '../db/client.js';
import { registros } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovoRegistro {
  titulo: string;
  idempotencyKey: string;
}

/** Domínio isolado do app: recebe o tenantId sempre por parâmetro (nunca do corpo). */
export async function criarRegistro(
  tx: TenantDb,
  tenantId: string,
  input: NovoRegistro,
) {
  const [criado] = await tx.insert(registros).values({
    id: randomUUID(),
    tenantId,
    titulo: input.titulo,
    idempotencyKey: input.idempotencyKey,
  }).onConflictDoNothing().returning();
  if (criado) return criado;

  const [existente] = await tx.select().from(registros).where(and(
    eq(registros.tenantId, tenantId),
    eq(registros.idempotencyKey, input.idempotencyKey),
  )).limit(1);
  if (!existente) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar o item.');
  }
  return existente;
}

export async function listarRegistros(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(registros)
    .where(eq(registros.tenantId, tenantId))
    .orderBy(desc(registros.createdAt));
}
