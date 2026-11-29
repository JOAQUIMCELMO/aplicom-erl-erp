import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { advances } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovoAdiantamento {
  collaboratorKey: string;
  amountCents: number;
  currency: string;
}

function visaAdiantamento(adiantamento: typeof advances.$inferSelect) {
  return {
    id: adiantamento.id,
    collaboratorKey: adiantamento.collaboratorKey,
    amountCents: adiantamento.amountCents,
    balanceCents: adiantamento.balanceCents,
    currency: adiantamento.currency,
    createdAt: adiantamento.createdAt,
  };
}

export async function criarAdiantamento(
  tx: TenantDb,
  tenantId: string,
  input: NovoAdiantamento,
) {
  const [criado] = await tx.insert(advances).values({
    id: uuidv7(),
    tenantId,
    collaboratorKey: input.collaboratorKey,
    amountCents: input.amountCents,
    balanceCents: input.amountCents,
    currency: input.currency,
  }).returning();
  if (!criado) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar o adiantamento.');
  }
  return visaAdiantamento(criado);
}

export async function listarAdiantamentos(tx: TenantDb, tenantId: string) {
  const registros = await tx.select().from(advances)
    .where(eq(advances.tenantId, tenantId))
    .orderBy(desc(advances.createdAt), desc(advances.id));
  return registros.map(visaAdiantamento);
}

export async function buscarAdiantamento(
  tx: TenantDb,
  tenantId: string,
  advanceId: string,
) {
  const [adiantamento] = await tx.select().from(advances)
    .where(and(eq(advances.tenantId, tenantId), eq(advances.id, advanceId)))
    .limit(1);
  if (!adiantamento) throw new AppError('NOT_FOUND', 'Adiantamento não encontrado.');
  return adiantamento;
}

/** A condição de saldo está no UPDATE para não haver débito parcial sob concorrência. */
export async function debitarAdiantamento(
  tx: TenantDb,
  tenantId: string,
  advanceId: string,
  valorCents: number,
) {
  const [atualizado] = await tx.update(advances)
    .set({ balanceCents: sql`${advances.balanceCents} - ${valorCents}` })
    .where(and(
      eq(advances.tenantId, tenantId),
      eq(advances.id, advanceId),
      gte(advances.balanceCents, valorCents),
    ))
    .returning();
  if (!atualizado) {
    throw new AppError('SALDO_INSUFICIENTE');
  }
  return atualizado;
}
