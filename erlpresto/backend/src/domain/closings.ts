import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { closingExceptions, closings } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovoFechamento {
  period: string;
  closesAt: Date;
}

function visaFechamento(fechamento: typeof closings.$inferSelect) {
  return {
    id: fechamento.id,
    period: fechamento.period,
    closesAt: fechamento.closesAt,
    status: fechamento.status,
    closedAt: fechamento.closedAt,
    createdAt: fechamento.createdAt,
  };
}

export async function criarFechamento(
  tx: TenantDb,
  tenantId: string,
  input: NovoFechamento,
) {
  const [criado] = await tx.insert(closings).values({
    id: uuidv7(),
    tenantId,
    period: input.period,
    closesAt: input.closesAt,
    status: 'open',
    closedAt: null,
  }).onConflictDoNothing().returning();
  if (!criado) {
    throw new AppError('INVALID_REQUEST', 'Já existe fechamento para este período.');
  }
  return visaFechamento(criado);
}

export async function listarFechamentos(tx: TenantDb, tenantId: string) {
  const registros = await tx.select().from(closings)
    .where(eq(closings.tenantId, tenantId))
    .orderBy(desc(closings.createdAt), desc(closings.id));
  return registros.map(visaFechamento);
}

export async function buscarFechamento(
  tx: TenantDb,
  tenantId: string,
  closingId: string,
) {
  const [fechamento] = await tx.select().from(closings)
    .where(and(eq(closings.tenantId, tenantId), eq(closings.id, closingId)))
    .limit(1);
  if (!fechamento) throw new AppError('NOT_FOUND', 'Fechamento não encontrado.');
  return fechamento;
}

export async function fecharPeriodo(
  tx: TenantDb,
  tenantId: string,
  closingId: string,
  actor: string,
) {
  // A linha é travada antes da transição: duas chamadas concorrentes não podem
  // registrar dois fechamentos para o mesmo período.
  const [fechamento] = await tx.select().from(closings).where(and(
    eq(closings.tenantId, tenantId), eq(closings.id, closingId),
  )).for('update').limit(1);
  if (!fechamento) throw new AppError('NOT_FOUND', 'Fechamento não encontrado.');
  if (fechamento.status === 'closed') return visaFechamento(fechamento);

  const [atualizado] = await tx.update(closings)
    .set({ status: 'closed', closedAt: new Date() })
    .where(and(
      eq(closings.tenantId, tenantId),
      eq(closings.id, closingId),
      eq(closings.status, 'open'),
    ))
    .returning();
  if (!atualizado) {
    throw new AppError('INVALID_REQUEST', 'O período não está aberto para fechamento.');
  }
  return visaFechamento(atualizado);
}

/**
 * A linha em closing_exceptions é, ao mesmo tempo, o registro da exceção e o
 * evento de reabertura: ela é append-only e guarda o justificativo e o ator.
 */
export async function reabrirPeriodo(
  tx: TenantDb,
  tenantId: string,
  closingId: string,
  actor: string,
  justification: string,
) {
  const fechamento = await buscarFechamento(tx, tenantId, closingId);
  if (fechamento.status !== 'closed') {
    throw new AppError('INVALID_REQUEST', 'Somente um período encerrado pode ser reaberto.');
  }
  const [atualizado] = await tx.update(closings)
    .set({ status: 'open', closedAt: null })
    .where(and(
      eq(closings.tenantId, tenantId),
      eq(closings.id, closingId),
      eq(closings.status, 'closed'),
    ))
    .returning();
  if (!atualizado) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível reabrir o período.');
  }

  await tx.insert(closingExceptions).values({
    id: uuidv7(),
    tenantId,
    closingId: fechamento.id,
    justification,
    actor,
  });

  return {
    id: atualizado.id,
    status: 'open' as const,
    closedAt: null,
    createdAt: atualizado.createdAt,
    justification,
  };
}

export async function periodoEncerrado(
  tx: TenantDb,
  tenantId: string,
  spentAt: Date,
): Promise<boolean> {
  const period = spentAt.toISOString().slice(0, 7);
  const [fechamento] = await tx.select().from(closings)
    .where(and(eq(closings.tenantId, tenantId), eq(closings.period, period)))
    .limit(1);
  if (!fechamento || fechamento.status !== 'closed' || !fechamento.closedAt) {
    return false;
  }

  // A exceção é o evento de reabertura. Apenas uma exceção posterior ao
  // fechamento vigente libera o período: se ele foi reaberto e fechado de novo,
  // a exceção antiga não pode continuar autorizando despesas retroativas.
  const [excecao] = await tx.select({
    createdAt: closingExceptions.createdAt,
  }).from(closingExceptions)
    .where(and(
      eq(closingExceptions.tenantId, tenantId),
      eq(closingExceptions.closingId, fechamento.id),
    ))
    .orderBy(desc(closingExceptions.createdAt), desc(closingExceptions.id))
    .limit(1);
  if (!excecao) return true;
  // Reabertura e refechamento podem ocorrer no mesmo milissegundo. Nesse caso
  // a exceção é anterior ao fechamento vigente e não pode liberar o período.
  return excecao.createdAt <= fechamento.closedAt;
}
