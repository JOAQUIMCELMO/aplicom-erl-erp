import { and, asc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { expenseEvents } from '../db/schema.js';
import { AppError } from '../errors.js';
import { buscarAdiantamento, debitarAdiantamento } from './advances.js';
import { buscarDespesa } from './expenses.js';

export async function liquidarAdiantamento(
  tx: TenantDb,
  tenantId: string,
  expenseId: string,
  advanceId: string,
  actor: string,
) {
  const despesa = await buscarDespesa(tx, tenantId, expenseId);
  if (despesa.status !== 'approved') {
    throw new AppError(
      'INVALID_REQUEST',
      'Somente despesas aprovadas podem liquidar adiantamentos.',
    );
  }
  if (despesa.advanceId && despesa.advanceId !== advanceId) {
    throw new AppError(
      'INVALID_REQUEST',
      'O adiantamento informado não é o vinculado a esta despesa.',
    );
  }

  const adiantamento = await buscarAdiantamento(tx, tenantId, advanceId);
  const [evento] = await tx.select().from(expenseEvents)
    .where(and(
      eq(expenseEvents.tenantId, tenantId),
      eq(expenseEvents.expenseId, expenseId),
      eq(expenseEvents.type, 'advance_settled'),
    ))
    .orderBy(asc(expenseEvents.createdAt), asc(expenseEvents.id))
    .limit(1);

  if (evento) {
    return {
      id: evento.id,
      expenseId,
      advanceId,
      valorCents: despesa.amountCents,
      balanceCents: adiantamento.balanceCents,
      createdAt: evento.createdAt,
    };
  }

  const debitado = await debitarAdiantamento(
    tx, tenantId, advanceId, despesa.amountCents,
  );
  const [registrado] = await tx.insert(expenseEvents).values({
    id: uuidv7(),
    tenantId,
    expenseId,
    type: 'advance_settled',
    actor,
  }).returning();
  if (!registrado) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar a liquidação.');
  }

  return {
    id: registrado.id,
    expenseId,
    advanceId,
    valorCents: despesa.amountCents,
    balanceCents: debitado.balanceCents,
    createdAt: registrado.createdAt,
  };
}
