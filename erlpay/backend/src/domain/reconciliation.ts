import { and, asc, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import {
  charges, reconciliationReviews, statements,
} from '../db/schema.js';

export interface ResultadoConciliacao {
  analisados: number;
  divergencias: number;
}

/**
 * Comparação interna: somente cria revisões. Nenhum status de cobrança é
 * alterado — a confirmação de pagamento depende de homologação (D17).
 */
export async function conciliar(tx: TenantDb, tenantId: string): Promise<ResultadoConciliacao> {
  const extratos = await tx
    .select()
    .from(statements)
    .where(eq(statements.tenantId, tenantId))
    .orderBy(asc(statements.createdAt));

  let divergencias = 0;
  for (const extrato of extratos) {
    const [cobranca] = await tx
      .select()
      .from(charges)
      .where(and(eq(charges.tenantId, tenantId), eq(charges.id, extrato.chargeId)))
      .limit(1);
    if (!cobranca) continue;

    const motivos: string[] = [];
    if (extrato.amountCents !== cobranca.amountCents) {
      motivos.push(
        `valor divergente: extrato=${extrato.amountCents}, cobrança=${cobranca.amountCents}`,
      );
    }
    if (extrato.currency !== cobranca.currency) {
      motivos.push(
        `moeda divergente: extrato=${extrato.currency}, cobrança=${cobranca.currency}`,
      );
    }
    if (motivos.length === 0) continue;

    divergencias += 1;
    const reason = motivos.join('; ');
    const [jaRegistrada] = await tx
      .select({ id: reconciliationReviews.id })
      .from(reconciliationReviews)
      .where(and(
        eq(reconciliationReviews.tenantId, tenantId),
        eq(reconciliationReviews.statementId, extrato.id),
        eq(reconciliationReviews.chargeId, cobranca.id),
        eq(reconciliationReviews.reason, reason),
      ))
      .limit(1);
    if (jaRegistrada) continue;

    await tx.insert(reconciliationReviews).values({
      id: uuidv7(),
      tenantId,
      statementId: extrato.id,
      chargeId: cobranca.id,
      reason,
    }).onConflictDoNothing();
  }

  return { analisados: extratos.length, divergencias };
}

export async function listarRevisoes(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(reconciliationReviews)
    .where(eq(reconciliationReviews.tenantId, tenantId))
    .orderBy(desc(reconciliationReviews.createdAt));
}
