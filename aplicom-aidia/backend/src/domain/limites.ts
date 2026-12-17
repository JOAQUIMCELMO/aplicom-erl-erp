import { and, eq, gte, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { tenantLimits, usage } from '../db/schema.js';
import { AppError } from '../errors.js';

export type AcaoLimite = 'block' | 'degrade_to_economy';

export interface EntradaLimite {
  monthlyBudgetCents: number;
  alertPct: number;
  onLimitAction: AcaoLimite;
}

export interface LimiteTenant extends EntradaLimite {
  id: string;
  tenantId: string;
  createdAt: string;
  updatedAt: string;
}

/** A5: situacao do teto mensal. Custo desconhecido nunca vira zero. */
export interface SituacaoTeto {
  configurado: boolean;
  monthlyBudgetCents: number | null;
  alertPct: number | null;
  onLimitAction: AcaoLimite | null;
  custoMtdCentavos: number | null;
  usoPct: number | null;
  atingido: boolean;
  aviso: boolean;
  degradar: boolean;
  custoInformado: boolean;
}

function paraLimite(registro: typeof tenantLimits.$inferSelect): LimiteTenant {
  return {
    id: registro.id,
    tenantId: registro.tenantId,
    monthlyBudgetCents: registro.monthlyBudgetCents,
    alertPct: registro.alertPct,
    onLimitAction: registro.onLimitAction as AcaoLimite,
    createdAt: registro.createdAt.toISOString(),
    updatedAt: registro.updatedAt.toISOString(),
  };
}

/** Upsert por tenant: a linha é única e nunca identifica o cliente fora do token. */
export async function definirLimite(
  tx: TenantDb,
  tenantId: string,
  entrada: EntradaLimite,
): Promise<LimiteTenant> {
  if (
    !Number.isSafeInteger(entrada.monthlyBudgetCents)
    || entrada.monthlyBudgetCents <= 0
    || !Number.isSafeInteger(entrada.alertPct)
    || entrada.alertPct < 1
    || entrada.alertPct > 100
    || (entrada.onLimitAction !== 'block' && entrada.onLimitAction !== 'degrade_to_economy')
  ) {
    throw new AppError('INVALID_REQUEST', 'Limite mensal inválido.');
  }

  const [registro] = await tx.insert(tenantLimits).values({
    id: uuidv7(),
    tenantId,
    monthlyBudgetCents: entrada.monthlyBudgetCents,
    alertPct: entrada.alertPct,
    onLimitAction: entrada.onLimitAction,
  }).onConflictDoUpdate({
    target: tenantLimits.tenantId,
    set: {
      monthlyBudgetCents: entrada.monthlyBudgetCents,
      alertPct: entrada.alertPct,
      onLimitAction: entrada.onLimitAction,
      updatedAt: new Date(),
    },
  }).returning();
  return paraLimite(registro!);
}

export async function obterLimite(
  tx: TenantDb,
  tenantId: string,
): Promise<LimiteTenant | null> {
  const [registro] = await tx.select().from(tenantLimits)
    .where(eq(tenantLimits.tenantId, tenantId)).limit(1);
  return registro ? paraLimite(registro) : null;
}

const SEM_TETO: SituacaoTeto = {
  configurado: false,
  monthlyBudgetCents: null,
  alertPct: null,
  onLimitAction: null,
  custoMtdCentavos: null,
  usoPct: null,
  atingido: false,
  aviso: false,
  degradar: false,
  custoInformado: false,
};

/**
 * A5/A6: soma somente custo informado pelo Core. Se nenhum custo foi informado,
 * `custoMtdCentavos` permanece null: sem estimativa local e sem bloqueio inventado.
 * Esta função apenas descreve a situação; nunca nega uma leitura.
 */
export async function calcularSituacaoTeto(
  tx: TenantDb,
  tenantId: string,
): Promise<SituacaoTeto> {
  const limite = await obterLimite(tx, tenantId);
  if (!limite) return { ...SEM_TETO };

  const linhas = await tx.select({ custo: usage.costInternalCents })
    .from(usage)
    .where(and(
      eq(usage.tenantId, tenantId),
      gte(usage.createdAt, sql`date_trunc('month', now())`),
    ));
  const custos = linhas
    .map((linha) => linha.custo)
    .filter((custo): custo is number => custo !== null);
  const custoMtdCentavos = custos.length > 0
    ? custos.reduce((soma, custo) => soma + custo, 0)
    : null;
  const usoPct = custoMtdCentavos === null
    ? null
    : (custoMtdCentavos / limite.monthlyBudgetCents) * 100;
  const atingido = usoPct !== null && usoPct >= 100;
  const aviso = usoPct !== null && usoPct >= limite.alertPct;

  return {
    configurado: true,
    monthlyBudgetCents: limite.monthlyBudgetCents,
    alertPct: limite.alertPct,
    onLimitAction: limite.onLimitAction,
    custoMtdCentavos,
    usoPct,
    atingido,
    aviso,
    degradar: atingido && limite.onLimitAction === 'degrade_to_economy',
    custoInformado: custos.length > 0,
  };
}

/** A5: nega antes do Core quando a ação configurada é `block`. */
export async function verificarTetoTenant(
  tx: TenantDb,
  tenantId: string,
): Promise<SituacaoTeto> {
  const situacao = await calcularSituacaoTeto(tx, tenantId);
  if (situacao.atingido && situacao.onLimitAction === 'block') {
    throw new AppError('QUOTA_EXCEEDED', 'O teto mensal da empresa foi atingido.', {
      motivo: 'TETO_TENANT',
      tipo: 'TETO_MENSAL',
      monthlyBudgetCents: situacao.monthlyBudgetCents,
      custoMtdCentavos: situacao.custoMtdCentavos,
      usoPct: situacao.usoPct,
    });
  }
  return situacao;
}
