import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { plans, subscriptions } from '../db/schema.js';
import { AppError } from '../errors.js';
import { obterPlano, type Plano } from './planos.js';

export type StatusAssinatura = 'ativa' | 'pausada' | 'cancelada';
type Periodo = 'mensal' | 'anual';

const DIAS: Record<Periodo, number> = { mensal: 30, anual: 365 };

export interface Assinatura {
  id: string;
  planId: string;
  plano: Plano;
  pendingPlanId: string | null;
  planoPendente: Plano | null;
  status: StatusAssinatura;
  startsAt: string;
  renewsAt: string;
  effectiveChangeAt: string | null;
}

function proximaData(periodo: Periodo, base: Date): Date {
  return new Date(base.getTime() + DIAS[periodo] * 86_400_000);
}

function paraAssinatura(
  registro: typeof subscriptions.$inferSelect,
  plano: Plano,
  planoPendente: Plano | null,
): Assinatura {
  return {
    id: registro.id,
    planId: registro.planId,
    plano,
    pendingPlanId: registro.pendingPlanId,
    planoPendente,
    status: registro.status as StatusAssinatura,
    startsAt: registro.startsAt.toISOString(),
    renewsAt: registro.renewsAt.toISOString(),
    effectiveChangeAt: registro.effectiveChangeAt?.toISOString() ?? null,
  };
}

export async function obterAssinatura(
  tx: TenantDb,
  tenantId: string,
  agora = new Date(),
): Promise<Assinatura | null> {
  const [registro] = await tx.select().from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId)).limit(1);
  if (!registro) return null;

  if (registro.pendingPlanId && registro.effectiveChangeAt
    && registro.effectiveChangeAt.getTime() <= agora.getTime()) {
    const planoPendente = await obterPlano(tx, tenantId, registro.pendingPlanId);
    await tx.update(subscriptions).set({
      planId: planoPendente.id,
      pendingPlanId: null,
      effectiveChangeAt: null,
      renewsAt: proximaData(planoPendente.billingPeriod, agora),
      updatedAt: agora,
    }).where(and(
      eq(subscriptions.id, registro.id), eq(subscriptions.tenantId, tenantId),
    ));
    registro.planId = planoPendente.id;
    registro.pendingPlanId = null;
    registro.effectiveChangeAt = null;
    registro.renewsAt = proximaData(planoPendente.billingPeriod, agora);
  }

  const plano = await obterPlano(tx, tenantId, registro.planId);
  const planoPendente = registro.pendingPlanId
    ? await obterPlano(tx, tenantId, registro.pendingPlanId)
    : null;
  return paraAssinatura(registro, plano, planoPendente);
}

export async function criarOuAlterarAssinatura(
  tx: TenantDb,
  tenantId: string,
  planoId: string,
  efeitoImediato: boolean,
  agora = new Date(),
): Promise<Assinatura> {
  const plano = await obterPlano(tx, tenantId, planoId);
  if (!plano.active) {
    throw new AppError('INVALID_STATE', 'Não é possível assinar um plano inativo.');
  }

  const atual = await obterAssinatura(tx, tenantId, agora);
  if (!atual) {
    const [registro] = await tx.insert(subscriptions).values({
      id: uuidv7(),
      tenantId,
      planId: plano.id,
      status: 'ativa',
      startsAt: agora,
      renewsAt: proximaData(plano.billingPeriod, agora),
      createdAt: agora,
      updatedAt: agora,
    }).returning();
    return paraAssinatura(registro!, plano, null);
  }

  if (atual.status !== 'ativa') {
    throw new AppError('INVALID_STATE', 'A assinatura precisa estar ativa para alterar o plano.');
  }

  if (efeitoImediato) {
    const [registro] = await tx.update(subscriptions).set({
      planId: plano.id,
      pendingPlanId: null,
      effectiveChangeAt: null,
      renewsAt: proximaData(plano.billingPeriod, agora),
      updatedAt: agora,
    }).where(and(
      eq(subscriptions.id, atual.id), eq(subscriptions.tenantId, tenantId),
    )).returning();
    return paraAssinatura(registro!, plano, null);
  }

  const [registro] = await tx.update(subscriptions).set({
    pendingPlanId: plano.id,
    effectiveChangeAt: new Date(atual.renewsAt),
    updatedAt: agora,
  }).where(and(
    eq(subscriptions.id, atual.id), eq(subscriptions.tenantId, tenantId),
  )).returning();
  return paraAssinatura(registro!, atual.plano, plano);
}

export async function alterarStatusAssinatura(
  tx: TenantDb,
  tenantId: string,
  status: Exclude<StatusAssinatura, 'ativa'>,
  agora = new Date(),
): Promise<Assinatura> {
  const atual = await obterAssinatura(tx, tenantId, agora);
  if (!atual) throw new AppError('NOT_FOUND', 'Nenhuma assinatura foi encontrada.');
  if (atual.status === 'cancelada') {
    throw new AppError('INVALID_STATE', 'A assinatura já está cancelada.');
  }
  const [registro] = await tx.update(subscriptions).set({
    status,
    pendingPlanId: null,
    effectiveChangeAt: null,
    updatedAt: agora,
  }).where(and(
    eq(subscriptions.id, atual.id), eq(subscriptions.tenantId, tenantId),
  )).returning();
  return paraAssinatura(registro!, atual.plano, null);
}

/** Consulta direta usada pelo rateio e pela verificação de cota. */
export async function assinaturaAtiva(
  tx: TenantDb,
  tenantId: string,
  agora = new Date(),
): Promise<{ id: string; plano: Plano; renewsAt: string; startsAt: string } | null> {
  const assinatura = await obterAssinatura(tx, tenantId, agora);
  if (!assinatura || assinatura.status !== 'ativa') return null;
  return {
    id: assinatura.id,
    plano: assinatura.plano,
    renewsAt: assinatura.renewsAt,
    startsAt: assinatura.startsAt,
  };
}

export { plans };
