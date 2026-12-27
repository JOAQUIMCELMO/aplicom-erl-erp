import { and, asc, eq, gte, lt, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import {
  accountingBatches, expenses, type LinhaContabil,
} from '../db/schema.js';
import { AppError } from '../errors.js';

function limitesDoPeriodo(period: string): { inicio: Date; fim: Date } {
  const [ano, mes] = period.split('-').map(Number);
  return {
    inicio: new Date(Date.UTC(ano ?? 1970, (mes ?? 1) - 1, 1)),
    fim: new Date(Date.UTC(ano ?? 1970, mes ?? 1, 1)),
  };
}

function visaLote(lote: typeof accountingBatches.$inferSelect) {
  return {
    id: lote.id,
    period: lote.period,
    totalCents: lote.totalCents,
    count: lote.count,
    lines: lote.lines,
    createdAt: lote.createdAt,
  };
}

/**
 * O lote é apenas um snapshot local das despesas aprovadas do tenant e do
 * período. Nenhum ERP externo é acessado e nenhuma capacidade é executada.
 */
export async function criarLoteContabil(
  tx: TenantDb,
  tenantId: string,
  period: string,
) {
  const { inicio, fim } = limitesDoPeriodo(period);
  const despesas = await tx.select().from(expenses)
    .where(and(
      eq(expenses.tenantId, tenantId),
      eq(expenses.status, 'approved'),
      gte(expenses.spentAt, inicio),
      lt(expenses.spentAt, fim),
    ))
    .orderBy(asc(expenses.createdAt), asc(expenses.id));

  const lines: LinhaContabil[] = despesas.map((despesa) => ({
    expenseId: despesa.id,
    description: despesa.description,
    amountCents: despesa.amountCents,
    category: despesa.category,
    costCenter: despesa.costCenter,
  }));
  const totalCents = lines.reduce((total, linha) => total + linha.amountCents, 0);

  const [criado] = await tx.insert(accountingBatches).values({
    id: uuidv7(),
    tenantId,
    period,
    totalCents,
    count: lines.length,
    lines,
  }).returning();
  if (!criado) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar o lote contábil.');
  }
  return visaLote(criado);
}

export async function listarLotesContabeis(tx: TenantDb, tenantId: string) {
  const registros = await tx.select().from(accountingBatches)
    .where(eq(accountingBatches.tenantId, tenantId))
    .orderBy(sql`${accountingBatches.createdAt} DESC, ${accountingBatches.id} DESC`);
  return registros.map(visaLote);
}
