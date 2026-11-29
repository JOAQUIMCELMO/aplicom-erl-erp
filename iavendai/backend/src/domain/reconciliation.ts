import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import {
  iavendaiEvents, journalLines, reconciliations, statementLines,
} from '../db/schema.js';
import { AppError } from '../errors.js';

export interface LinhaExtratoInput {
  statementDate: Date;
  description: string;
  amountCents: number;
  externalReference: string;
}

function respostaLinha(linha: typeof statementLines.$inferSelect) {
  return {
    id: linha.id,
    statementDate: linha.statementDate,
    description: linha.description,
    amountCents: linha.amountCents,
    externalReference: linha.externalReference,
    reconciled: linha.reconciled,
    createdAt: linha.createdAt,
  };
}

function respostaConciliacao(linha: typeof reconciliations.$inferSelect) {
  return {
    id: linha.id,
    statementLineId: linha.statementLineId,
    journalLineId: linha.journalLineId,
    status: linha.status,
    differenceCents: linha.differenceCents,
    createdAt: linha.createdAt,
  };
}

export async function listarLinhasExtrato(tx: TenantDb, tenantId: string) {
  const linhas = await tx.select().from(statementLines)
    .where(eq(statementLines.tenantId, tenantId))
    .orderBy(desc(statementLines.createdAt));
  return linhas.map(respostaLinha);
}

export async function registrarLinhaExtrato(tenantId: string, input: LinhaExtratoInput) {
  return withTenant(tenantId, async (tx) => {
    const [linha] = await tx.insert(statementLines).values({
      id: uuidv7(), tenantId,
      statementDate: input.statementDate,
      description: input.description,
      amountCents: input.amountCents,
      externalReference: input.externalReference,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar linha de extrato.');
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'statement_line', entityId: linha.id, type: 'created',
      metadata: { externalReference: linha.externalReference },
    });
    return respostaLinha(linha);
  });
}

export async function conciliar(
  tenantId: string,
  input: { statementLineId: string; journalLineId: string },
) {
  return withTenant(tenantId, async (tx) => {
    const [extrato] = await tx.select().from(statementLines).where(and(
      eq(statementLines.tenantId, tenantId),
      eq(statementLines.id, input.statementLineId),
    )).limit(1);
    if (!extrato) throw new AppError('NOT_FOUND', 'Linha de extrato não encontrada.');

    const [linha] = await tx.select().from(journalLines).where(and(
      eq(journalLines.tenantId, tenantId),
      eq(journalLines.id, input.journalLineId),
    )).limit(1);
    if (!linha) throw new AppError('NOT_FOUND', 'Linha de lançamento não encontrada.');

    const differenceCents = Math.abs(
      extrato.amountCents - (linha.debitCents - linha.creditCents),
    );
    const status = differenceCents === 0 ? 'matched' : 'divergent';
    const [conciliacao] = await tx.insert(reconciliations).values({
      id: uuidv7(), tenantId,
      statementLineId: extrato.id, journalLineId: linha.id,
      status, differenceCents,
    }).returning();
    await tx.update(statementLines)
      .set({ reconciled: true })
      .where(and(
        eq(statementLines.tenantId, tenantId),
        eq(statementLines.id, extrato.id),
      ));
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'reconciliation', entityId: conciliacao!.id,
      type: 'created',
      metadata: { status, differenceCents },
    });
    return respostaConciliacao(conciliacao!);
  });
}

/** Somente divergências podem passar por revisão humana. */
export async function revisarConciliacao(
  tenantId: string,
  id: string,
  input: { actor: string; note: string },
) {
  return withTenant(tenantId, async (tx) => {
    const [conciliacao] = await tx.select().from(reconciliations).where(and(
      eq(reconciliations.tenantId, tenantId),
      eq(reconciliations.id, id),
    )).limit(1);
    if (!conciliacao) throw new AppError('NOT_FOUND', 'Conciliação não encontrada.');
    if (conciliacao.status !== 'divergent') {
      throw new AppError('INVALID_STATE', 'Somente conciliações divergentes exigem revisão.');
    }
    const agora = new Date();
    const [revisada] = await tx.update(reconciliations).set({
      status: 'reviewed', reviewedBy: input.actor,
      reviewedAt: agora, note: input.note,
    }).where(and(
      eq(reconciliations.tenantId, tenantId),
      eq(reconciliations.id, id),
      eq(reconciliations.status, 'divergent'),
    )).returning();
    if (!revisada) {
      throw new AppError('INVALID_STATE', 'A conciliação não está mais pendente de revisão.');
    }
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'reconciliation', entityId: id, type: 'reviewed',
      actor: input.actor, metadata: { differenceCents: conciliacao.differenceCents },
    });
    return {
      id: revisada.id,
      statementLineId: revisada.statementLineId,
      journalLineId: revisada.journalLineId,
      status: revisada.status,
      differenceCents: revisada.differenceCents,
      reviewedBy: revisada.reviewedBy,
      reviewedAt: revisada.reviewedAt,
    };
  });
}

export async function listarConciliacoes(tx: TenantDb, tenantId: string) {
  const linhas = await tx.select().from(reconciliations)
    .where(eq(reconciliations.tenantId, tenantId))
    .orderBy(desc(reconciliations.createdAt));
  return linhas.map(respostaConciliacao);
}
