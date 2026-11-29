import { eq } from 'drizzle-orm';
import type { TenantDb } from '../db/client.js';
import { accounts } from '../db/schema.js';
import { linhasPublicadas } from './journal.js';

interface ContaResumo {
  id: string;
  code: string;
  name: string;
  type: string;
}

async function mapaDeContas(tx: TenantDb, tenantId: string) {
  const linhas = await tx.select({
    id: accounts.id, code: accounts.code, name: accounts.name, type: accounts.type,
  }).from(accounts).where(eq(accounts.tenantId, tenantId));
  return new Map<string, ContaResumo>(linhas.map((linha) => [linha.id, linha]));
}

/** Balanço: saldo por conta = débitos − créditos dos lançamentos publicados. */
export async function balanco(
  tx: TenantDb,
  tenantId: string,
  periodId?: string,
) {
  const linhas = await linhasPublicadas(tx, tenantId, periodId);
  const contas = await mapaDeContas(tx, tenantId);
  const saldos = new Map<string, number>();
  let totalDebitCents = 0;
  let totalCreditCents = 0;
  for (const linha of linhas) {
    totalDebitCents += linha.debitCents;
    totalCreditCents += linha.creditCents;
    saldos.set(
      linha.accountId,
      (saldos.get(linha.accountId) ?? 0) + linha.debitCents - linha.creditCents,
    );
  }
  const detalhes = Array.from(saldos.entries()).flatMap(([id, balanceCents]) => {
    const conta = contas.get(id);
    return conta ? [{ accountId: id, code: conta.code, name: conta.name, balanceCents }] : [];
  }).sort((a, b) => a.code.localeCompare(b.code));
  return {
    periodId: periodId ?? null,
    totalDebitCents,
    totalCreditCents,
    accounts: detalhes,
    generatedAt: new Date(),
  };
}

/** DRE: receitas = créditos − débitos; despesas = débitos − créditos. */
export async function dre(
  tx: TenantDb,
  tenantId: string,
  periodId?: string,
) {
  const linhas = await linhasPublicadas(tx, tenantId, periodId);
  const contas = await mapaDeContas(tx, tenantId);
  let revenuesCents = 0;
  let expensesCents = 0;
  for (const linha of linhas) {
    const conta = contas.get(linha.accountId);
    if (!conta) continue;
    if (conta.type === 'revenue') {
      revenuesCents += linha.creditCents - linha.debitCents;
    } else if (conta.type === 'expense') {
      expensesCents += linha.debitCents - linha.creditCents;
    }
  }
  return {
    periodId: periodId ?? null,
    revenuesCents,
    expensesCents,
    resultCents: revenuesCents - expensesCents,
    generatedAt: new Date(),
  };
}

/** Fluxo de caixa: entradas e saídas nas contas de ativo do tenant. */
export async function fluxoDeCaixa(
  tx: TenantDb,
  tenantId: string,
  periodId?: string,
) {
  const linhas = await linhasPublicadas(tx, tenantId, periodId);
  const contas = await mapaDeContas(tx, tenantId);
  let inflowsCents = 0;
  let outflowsCents = 0;
  for (const linha of linhas) {
    const conta = contas.get(linha.accountId);
    if (!conta || conta.type !== 'asset') continue;
    inflowsCents += linha.debitCents;
    outflowsCents += linha.creditCents;
  }
  return {
    periodId: periodId ?? null,
    inflowsCents,
    outflowsCents,
    netCents: inflowsCents - outflowsCents,
    generatedAt: new Date(),
  };
}
