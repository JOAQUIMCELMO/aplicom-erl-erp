import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import {
  commissions, goals, opportunities, proposals, stageHistory,
} from '../db/schema.js';

export async function previsaoReceita(tx: TenantDb, tenantId: string) {
  const linhas = await tx.select({
    stage: opportunities.stage,
    quantidade: sql<number>`count(*)::int`,
    valorCents: sql<number>`coalesce(sum(
      ${opportunities.amountCents} * ${opportunities.probability}
    ) / 100.0, 0)`,
  }).from(opportunities)
    .where(
      and(
        eq(opportunities.tenantId, tenantId),
        sql`${opportunities.stage} <> 'closed_lost'`,
      ),
    )
    .groupBy(opportunities.stage);

  const porEtapa = linhas.map((linha) => ({
    stage: linha.stage,
    quantidade: Number(linha.quantidade),
    valorCents: Math.round(Number(linha.valorCents)),
  }));
  return {
    por_etapa: porEtapa,
    total_cents: porEtapa.reduce((soma, linha) => soma + linha.valorCents, 0),
  };
}

/**
 * CA-RCAFACIL-004: somente propostas aprovadas (ou já enviadas, que passaram por
 * aprovação) entram no cálculo. Nada é recalculado sobre rascunhos.
 */
export async function calcularComissoes(
  tx: TenantDb,
  tenantId: string,
  rateBps: number,
) {
  const elegiveis = await tx.select({
    proposalId: proposals.id,
    opportunityId: opportunities.id,
    ownerId: opportunities.ownerId,
    amountCents: opportunities.amountCents,
  }).from(proposals)
    .innerJoin(opportunities, eq(proposals.opportunityId, opportunities.id))
    .leftJoin(commissions, eq(commissions.proposalId, proposals.id))
    .where(
      and(
        eq(proposals.tenantId, tenantId),
        inArray(proposals.status, ['approved', 'sent']),
        isNull(commissions.id),
      ),
    );

  const criadas = [];
  for (const item of elegiveis) {
    const [comissao] = await tx.insert(commissions).values({
      id: uuidv7(),
      tenantId,
      proposalId: item.proposalId,
      opportunityId: item.opportunityId,
      ownerId: item.ownerId,
      rateBps,
      amountCents: Math.round(item.amountCents * rateBps / 10_000),
      status: 'pending',
    }).onConflictDoNothing().returning();
    if (comissao) criadas.push(comissao);
  }
  return criadas;
}

export async function listarComissoes(tx: TenantDb, tenantId: string) {
  return tx.select().from(commissions)
    .where(eq(commissions.tenantId, tenantId))
    .orderBy(desc(commissions.createdAt));
}

export async function criarMeta(
  tx: TenantDb,
  tenantId: string,
  input: {
    ownerId: string;
    periodStart: string;
    periodEnd: string;
    targetCents: number;
  },
) {
  const [meta] = await tx.insert(goals).values({
    id: uuidv7(),
    tenantId,
    ownerId: input.ownerId,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    targetCents: input.targetCents,
  }).returning();
  return meta;
}

export async function listarMetas(tx: TenantDb, tenantId: string) {
  const metas = await tx.select().from(goals)
    .where(eq(goals.tenantId, tenantId))
    .orderBy(desc(goals.periodStart));

  // O atingimento é reconhecido na data em que a oportunidade entrou em
  // closed_won, registrada no histórico de etapas — não na criação dela.
  const ganhos = await tx.select({
    opportunityId: stageHistory.opportunityId,
    ownerId: opportunities.ownerId,
    amountCents: opportunities.amountCents,
    ganhaEm: stageHistory.createdAt,
  }).from(stageHistory)
    .innerJoin(opportunities, eq(stageHistory.opportunityId, opportunities.id))
    .where(and(
      eq(stageHistory.tenantId, tenantId),
      eq(opportunities.tenantId, tenantId),
      eq(stageHistory.toStage, 'closed_won'),
    ))
    .orderBy(asc(stageHistory.createdAt));

  // Uma oportunidade pode voltar de closed_won e ser reconquistada; o valor é
  // contado uma única vez, pela primeira conquista.
  const vistos = new Set<string>();
  const fechadas = ganhos.filter((item) => {
    if (vistos.has(item.opportunityId)) return false;
    vistos.add(item.opportunityId);
    return true;
  });

  return metas.map((meta) => {
    const inicio = new Date(`${meta.periodStart}T00:00:00Z`);
    const fim = new Date(`${meta.periodEnd}T23:59:59Z`);
    const atingidoCents = fechadas
      .filter((item) => item.ownerId === meta.ownerId)
      .filter((item) => item.ganhaEm >= inicio && item.ganhaEm <= fim)
      .reduce((soma, item) => soma + item.amountCents, 0);
    return {
      ...meta,
      atingido_cents: atingidoCents,
      percentual: meta.targetCents > 0
        ? Math.round((atingidoCents / meta.targetCents) * 100)
        : 0,
    };
  });
}
