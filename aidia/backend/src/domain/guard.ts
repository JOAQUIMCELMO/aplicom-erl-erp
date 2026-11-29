import { and, eq, gte } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { config } from '../config.js';
import { withTenant, type TenantDb } from '../db/client.js';
import { guardEvents, usage } from '../db/schema.js';
import { AppError } from '../errors.js';
import { origemApp, textoOpaco, tipoDeTarefa } from './consumo.js';
import { verificarCota, type VerificacaoCota } from './cotas.js';

export type BudgetMode = 'auto' | 'economy' | 'strict_primary';

export interface EntradaGuard {
  projectId: string;
  capability: string;
  workflowRef?: string | null;
  originAppCode?: string | null;
  unidadeNegocioRef?: string | null;
  taskType?: string | null;
  budgetMode?: BudgetMode;
}

export interface ResultadoGuard extends VerificacaoCota {
  workflowRef: string | null;
  originAppCode: string | null;
  taskType: string | null;
  passosWorkflow: number;
  custoWorkflowCentavos: number | null;
  limitePassosWorkflow: number;
  limiteCustoWorkflowCentavos: number;
  avisoOrcamento: boolean;
  limiteAvisoPct: number;
  budgetMode: BudgetMode;
  degradacaoPermitida: boolean;
}

export interface EventoBloqueio {
  tenantId: string;
  projectId: string;
  originAppCode?: string | null;
  taskType?: string | null;
  workflowRef?: string | null;
  reason: 'QUOTA_EXCEEDED' | 'BLOCKED_LOOP';
}

/** Auditoria da negativa: gravada em transação separada, nunca junto do efeito negado. */
export async function registrarEventoBloqueio(evento: EventoBloqueio): Promise<void> {
  await withTenant(evento.tenantId, (tx) => tx.insert(guardEvents).values({
    id: uuidv7(),
    tenantId: evento.tenantId,
    projectId: evento.projectId,
    originAppCode: origemApp(evento.originAppCode),
    taskType: tipoDeTarefa(evento.taskType),
    workflowRef: textoOpaco(evento.workflowRef, 128, 'workflow_ref'),
    reason: evento.reason,
  }));
}

/**
 * A2: compõe a cota contratada com o circuit breaker por workflow e o aviso
 * antecipado de orçamento. Nega antes do Core; nenhum preço é calculado aqui.
 */
export async function verificarGuard(
  tx: TenantDb,
  tenantId: string,
  entrada: EntradaGuard,
): Promise<ResultadoGuard> {
  const cota = await verificarCota(tx, tenantId, entrada.projectId, entrada.capability);
  const workflowRef = textoOpaco(entrada.workflowRef, 128, 'workflow_ref');
  const originAppCode = origemApp(entrada.originAppCode);
  const taskType = tipoDeTarefa(entrada.taskType);
  textoOpaco(entrada.unidadeNegocioRef, 128, 'unidade_negocio_ref');

  const budgetMode = entrada.budgetMode ?? 'auto';
  const limiteAvisoPct = budgetMode === 'economy'
    ? Math.max(1, config.alertThresholdPct - 10)
    : config.alertThresholdPct;
  const usoRequests = cota.limiteRequests > 0
    ? (cota.usadoRequests / cota.limiteRequests) * 100
    : 0;
  const usoTokens = cota.limiteTokens > 0
    ? (cota.usadoTokens / cota.limiteTokens) * 100
    : 0;
  const avisoOrcamento = Math.max(usoRequests, usoTokens) >= limiteAvisoPct;

  let passosWorkflow = 0;
  let custoWorkflowCentavos: number | null = null;
  if (workflowRef !== null) {
    const registros = await tx.select({
      custo: usage.costInternalCents,
    }).from(usage).where(and(
      eq(usage.tenantId, tenantId),
      eq(usage.workflowRef, workflowRef),
      gte(usage.createdAt, new Date(cota.ciclo.startsAt)),
    ));
    passosWorkflow = registros.length;
    const custos = registros
      .map((registro) => registro.custo)
      .filter((custo): custo is number => custo !== null);
    custoWorkflowCentavos = custos.length > 0
      ? custos.reduce((soma, custo) => soma + custo, 0)
      : null;
    if (
      passosWorkflow >= config.maxStepsPerWorkflow
      || (custoWorkflowCentavos !== null
        && custoWorkflowCentavos >= config.maxCostCentsPerWorkflow)
    ) {
      throw new AppError('QUOTA_EXCEEDED', 'O fluxo atingiu o limite de segurança contra loops.', {
        motivo: 'BLOCKED_LOOP',
        workflowRef,
        passosWorkflow,
        custoWorkflowCentavos,
        limitePassos: config.maxStepsPerWorkflow,
        limiteCustoCentavos: config.maxCostCentsPerWorkflow,
      });
    }
  }

  return {
    ...cota,
    workflowRef,
    originAppCode,
    taskType,
    passosWorkflow,
    custoWorkflowCentavos,
    limitePassosWorkflow: config.maxStepsPerWorkflow,
    limiteCustoWorkflowCentavos: config.maxCostCentsPerWorkflow,
    avisoOrcamento,
    limiteAvisoPct,
    budgetMode,
    degradacaoPermitida: budgetMode !== 'strict_primary',
  };
}
