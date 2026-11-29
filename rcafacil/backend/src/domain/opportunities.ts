import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import {
  activities, opportunities, stageHistory,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { buscarContato } from './contacts.js';

export const ETAPAS = [
  'prospecting', 'qualification', 'proposal', 'negotiation',
  'closed_won', 'closed_lost',
] as const;

export interface NovaOportunidade {
  contactId: string;
  title: string;
  amountCents: number;
  stage: string;
  probability: number;
  ownerId: string;
}

export async function criarOportunidade(
  tx: TenantDb,
  tenantId: string,
  input: NovaOportunidade,
) {
  await buscarContato(tx, tenantId, input.contactId);
  const [oportunidade] = await tx.insert(opportunities).values({
    id: uuidv7(),
    tenantId,
    contactId: input.contactId,
    title: input.title.trim(),
    amountCents: input.amountCents,
    stage: input.stage,
    probability: input.probability,
    ownerId: input.ownerId,
  }).returning();

  await tx.insert(stageHistory).values({
    id: uuidv7(),
    tenantId,
    opportunityId: oportunidade.id,
    fromStage: null,
    toStage: input.stage,
    actor: input.ownerId,
    reason: 'criação da oportunidade',
  });
  return oportunidade;
}

export async function listarOportunidades(
  tx: TenantDb,
  tenantId: string,
  stage?: string,
) {
  return tx
    .select()
    .from(opportunities)
    .where(
      stage
        ? and(eq(opportunities.tenantId, tenantId), eq(opportunities.stage, stage))
        : eq(opportunities.tenantId, tenantId),
    )
    .orderBy(desc(opportunities.createdAt));
}

export async function buscarOportunidade(
  tx: TenantDb,
  tenantId: string,
  opportunityId: string,
) {
  const [oportunidade] = await tx
    .select()
    .from(opportunities)
    .where(
      and(eq(opportunities.tenantId, tenantId), eq(opportunities.id, opportunityId)),
    )
    .limit(1);
  if (!oportunidade) {
    throw new AppError('NOT_FOUND', 'Oportunidade não encontrada.');
  }
  return oportunidade;
}

/**
 * CA-RCAFACIL-002: toda mudança de etapa grava quem moveu, quando e o motivo.
 * O histórico é append-only por trigger no banco.
 */
export async function moverEtapa(
  tx: TenantDb,
  tenantId: string,
  opportunityId: string,
  input: { toStage: string; actor: string; reason: string },
) {
  const oportunidade = await buscarOportunidade(tx, tenantId, opportunityId);
  if (oportunidade.stage === input.toStage) {
    throw new AppError('INVALID_REQUEST', 'A oportunidade já está nesta etapa.');
  }

  await tx.insert(stageHistory).values({
    id: uuidv7(),
    tenantId,
    opportunityId,
    fromStage: oportunidade.stage,
    toStage: input.toStage,
    actor: input.actor,
    reason: input.reason.trim(),
  });
  const [atualizada] = await tx
    .update(opportunities)
    .set({ stage: input.toStage, updatedAt: new Date() })
    .where(
      and(eq(opportunities.tenantId, tenantId), eq(opportunities.id, opportunityId)),
    )
    .returning();
  return atualizada;
}

export async function historicoEtapas(
  tx: TenantDb,
  tenantId: string,
  opportunityId: string,
) {
  await buscarOportunidade(tx, tenantId, opportunityId);
  return tx
    .select()
    .from(stageHistory)
    .where(
      and(eq(stageHistory.tenantId, tenantId), eq(stageHistory.opportunityId, opportunityId)),
    );
}

export async function criarAtividade(
  tx: TenantDb,
  tenantId: string,
  opportunityId: string,
  input: {
    kind: 'call' | 'meeting' | 'task';
    description: string;
    dueAt?: Date;
  },
) {
  await buscarOportunidade(tx, tenantId, opportunityId);
  const [atividade] = await tx.insert(activities).values({
    id: uuidv7(),
    tenantId,
    opportunityId,
    kind: input.kind,
    description: input.description.trim(),
    dueAt: input.dueAt ?? null,
    completedAt: null,
  }).returning();
  return atividade;
}

export async function listarAtividades(
  tx: TenantDb,
  tenantId: string,
  opportunityId: string,
) {
  await buscarOportunidade(tx, tenantId, opportunityId);
  return tx
    .select()
    .from(activities)
    .where(
      and(eq(activities.tenantId, tenantId), eq(activities.opportunityId, opportunityId)),
    )
    .orderBy(desc(activities.createdAt));
}

export async function concluirAtividade(
  tx: TenantDb,
  tenantId: string,
  activityId: string,
) {
  const [atividade] = await tx
    .update(activities)
    .set({ completedAt: new Date() })
    .where(and(eq(activities.tenantId, tenantId), eq(activities.id, activityId)))
    .returning();
  if (!atividade) throw new AppError('NOT_FOUND', 'Atividade não encontrada.');
  return atividade;
}
