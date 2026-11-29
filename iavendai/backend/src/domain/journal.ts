import { and, asc, eq, inArray } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import { iavendaiEvents, journalEntries, journalLines } from '../db/schema.js';
import { AppError } from '../errors.js';
import { validarContaParaLancamento } from './accounts.js';
import { exigirPeriodoAberto } from './periods.js';

export interface LinhaInput {
  accountId: string;
  debitCents: number;
  creditCents: number;
}

export interface LancamentoInput {
  entryDate?: Date;
  description: string;
  lines: LinhaInput[];
  periodId?: string;
}

function respostaLancamento(
  linha: typeof journalEntries.$inferSelect,
  reversesEntryId: string | null = linha.reversesEntryId,
) {
  return {
    id: linha.id,
    entryDate: linha.entryDate,
    description: linha.description,
    status: linha.status,
    periodId: linha.periodId,
    totalDebitCents: linha.totalDebitCents,
    totalCreditCents: linha.totalCreditCents,
    createdAt: linha.createdAt,
    reversesEntryId,
  };
}

export async function listarLancamentos(tx: TenantDb, tenantId: string) {
  const entradas = await tx.select().from(journalEntries)
    .where(eq(journalEntries.tenantId, tenantId))
    .orderBy(asc(journalEntries.createdAt));
  const linhas = await tx.select().from(journalLines)
    .where(eq(journalLines.tenantId, tenantId));
  return entradas.map((entrada) => ({
    ...respostaLancamento(entrada),
    lines: linhas.filter((linha) => linha.journalEntryId === entrada.id),
  }));
}

export async function buscarLancamento(tx: TenantDb, tenantId: string, id: string) {
  const [linha] = await tx.select().from(journalEntries).where(and(
    eq(journalEntries.tenantId, tenantId), eq(journalEntries.id, id),
  )).limit(1);
  if (!linha) throw new AppError('NOT_FOUND', 'Lançamento não encontrado.');
  return linha;
}

/**
 * Tudo em UMA transação: validação de saldo, período e contas, cabeçalho,
 * linhas e evento. Qualquer falha faz rollback — sem linha ou evento órfão.
 */
export async function criarLancamento(tenantId: string, input: LancamentoInput) {
  return withTenant(tenantId, async (tx) => {
    if (input.lines.length < 2) {
      throw new AppError(
        'INVALID_REQUEST',
        'O lançamento precisa ter pelo menos duas linhas.',
      );
    }
    const entryDate = input.entryDate ?? new Date();

    await exigirPeriodoAberto(tx, tenantId, entryDate, input.periodId ?? null);
    for (const linha of input.lines) {
      await validarContaParaLancamento(tx, tenantId, linha.accountId, entryDate);
    }

    const totalDebitCents = input.lines.reduce((total, linha) => total + linha.debitCents, 0);
    const totalCreditCents = input.lines.reduce((total, linha) => total + linha.creditCents, 0);
    if (totalDebitCents !== totalCreditCents) {
      throw new AppError('ENTRY_UNBALANCED', undefined, {
        totalDebitCents, totalCreditCents,
      });
    }

    const [entrada] = await tx.insert(journalEntries).values({
      id: uuidv7(), tenantId, entryDate,
      description: input.description, status: 'posted',
      periodId: input.periodId ?? null,
      totalDebitCents, totalCreditCents,
    }).returning();
    await tx.insert(journalLines).values(input.lines.map((linha) => ({
      id: uuidv7(), tenantId,
      journalEntryId: entrada!.id,
      accountId: linha.accountId,
      debitCents: linha.debitCents,
      creditCents: linha.creditCents,
    })));
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'journal_entry', entityId: entrada!.id, type: 'posted',
      metadata: { totalDebitCents, totalCreditCents },
    });
    return respostaLancamento(entrada!);
  });
}

/** Estorno nunca toca o original: cria um novo lançamento compensatório. */
export async function estornarLancamento(
  tenantId: string,
  entryId: string,
  actor: string,
) {
  return withTenant(tenantId, async (tx) => {
    const original = await buscarLancamento(tx, tenantId, entryId);
    const [anterior] = await tx.select({ id: journalEntries.id })
      .from(journalEntries).where(and(
        eq(journalEntries.tenantId, tenantId),
        eq(journalEntries.reversesEntryId, entryId),
      )).limit(1);
    if (anterior) {
      throw new AppError('INVALID_STATE', 'Este lançamento já foi estornado.');
    }

    const linhas = await tx.select().from(journalLines).where(and(
      eq(journalLines.tenantId, tenantId),
      eq(journalLines.journalEntryId, entryId),
    )).orderBy(asc(journalLines.createdAt));
    if (linhas.length < 2) {
      throw new AppError('INVALID_STATE', 'O lançamento original não possui linhas íntegras.');
    }

    const entryDate = new Date();
    await exigirPeriodoAberto(tx, tenantId, entryDate, original.periodId ?? null);
    for (const linha of linhas) {
      await validarContaParaLancamento(tx, tenantId, linha.accountId, entryDate);
    }

    const [estorno] = await tx.insert(journalEntries).values({
      id: uuidv7(), tenantId, entryDate,
      description: `Estorno de ${original.description}`,
      status: 'posted', periodId: original.periodId,
      totalDebitCents: original.totalCreditCents,
      totalCreditCents: original.totalDebitCents,
      reversesEntryId: original.id,
    }).returning();
    await tx.insert(journalLines).values(linhas.map((linha) => ({
      id: uuidv7(), tenantId,
      journalEntryId: estorno!.id,
      accountId: linha.accountId,
      debitCents: linha.creditCents,
      creditCents: linha.debitCents,
    })));
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'journal_entry', entityId: estorno!.id, type: 'reversed',
      actor,
      metadata: { originalId: original.id },
    });
    return respostaLancamento(estorno!, original.id);
  });
}

/** Linhas publicadas de um período (ou de todo o tenant) para os relatórios. */
export async function linhasPublicadas(
  tx: TenantDb,
  tenantId: string,
  periodId?: string,
) {
  const condicoes = [eq(journalEntries.tenantId, tenantId)];
  if (periodId) condicoes.push(eq(journalEntries.periodId, periodId));
  const entradas = await tx.select({
    id: journalEntries.id,
  }).from(journalEntries).where(and(...condicoes));
  if (entradas.length === 0) return [];

  const ids = entradas.map((entrada) => entrada.id);
  const linhas: Array<typeof journalLines.$inferSelect> = [];
  // Evita consultas com listas gigantes em uma única cláusula IN.
  for (let inicio = 0; inicio < ids.length; inicio += 200) {
    linhas.push(...await tx.select().from(journalLines).where(and(
      eq(journalLines.tenantId, tenantId),
      inArray(journalLines.journalEntryId, ids.slice(inicio, inicio + 200)),
    )));
  }
  return linhas;
}
