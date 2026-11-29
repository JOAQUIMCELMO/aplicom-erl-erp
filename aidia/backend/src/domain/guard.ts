import { and, desc, eq, gte } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { config, limitesTask, type LimiteTask } from '../config.js';
import { withTenant, type TenantDb } from '../db/client.js';
import { guardEvents, taskPolicies, usage } from '../db/schema.js';
import { AppError } from '../errors.js';
import { origemApp, textoOpaco, tipoDeTarefa } from './consumo.js';
import { verificarCota, type VerificacaoCota } from './cotas.js';
import { verificarTetoTenant, type SituacaoTeto } from './limites.js';

export type BudgetMode = 'auto' | 'economy' | 'strict_primary';
export type OrigemLimite = 'tabela' | 'padrao_task' | 'config';

export interface EntradaGuard {
  projectId: string;
  capability: string;
  workflowRef?: string | null;
  originAppCode?: string | null;
  unidadeNegocioRef?: string | null;
  taskType?: string | null;
  budgetMode?: BudgetMode;
  /** Código do último erro ainda não registrado, para detectar repetição. */
  primaryErrorCode?: string | null;
}

export interface ResultadoGuard extends VerificacaoCota {
  workflowRef: string | null;
  originAppCode: string | null;
  taskType: string | null;
  passosWorkflow: number;
  custoWorkflowCentavos: number | null;
  limitePassosWorkflow: number;
  limiteCustoWorkflowCentavos: number;
  limiteAvisoPct: number;
  origemLimite: OrigemLimite;
  avisoOrcamento: boolean;
  budgetMode: BudgetMode;
  degradacaoPermitida: boolean;
  tetoTenant: SituacaoTeto;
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

async function obterLimite(
  tx: TenantDb,
  tenantId: string,
  originAppCode: string | null,
  taskType: string | null,
): Promise<{ limite: LimiteTask; origem: OrigemLimite }> {
  const global: LimiteTask = {
    maxSteps: config.maxStepsPerWorkflow,
    maxCostCents: config.maxCostCentsPerWorkflow,
    alertPct: config.alertThresholdPct,
  };
  if (originAppCode === null || taskType === null) return { limite: global, origem: 'config' };

  const [politica] = await tx.select({
    maxSteps: taskPolicies.maxSteps,
    maxCostCents: taskPolicies.maxCostCents,
    alertPct: taskPolicies.alertPct,
  }).from(taskPolicies).where(and(
    eq(taskPolicies.tenantId, tenantId),
    eq(taskPolicies.appCode, originAppCode),
    eq(taskPolicies.taskType, taskType),
  )).limit(1);
  if (politica) return { limite: politica, origem: 'tabela' };

  const padrao = limitesTask[taskType];
  return padrao
    ? { limite: padrao, origem: 'padrao_task' }
    : { limite: global, origem: 'config' };
}

/**
 * A2/A7: compõe a cota contratada com o circuit breaker por workflow,
 * política por app/task e detecção de erro repetido. Nega antes do Core;
 * nenhum preço é calculado aqui.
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
  const codigoErroAtual = textoOpaco(entrada.primaryErrorCode, 80, 'primary_error_code');
  const tetoTenant = await verificarTetoTenant(tx, tenantId);

  const { limite, origem } = await obterLimite(tx, tenantId, originAppCode, taskType);
  /** A5: a política do cliente pode forçar economia quando o teto é atingido. */
  const budgetMode: BudgetMode = tetoTenant.degradar ? 'economy' : (entrada.budgetMode ?? 'auto');
  const limiteAvisoPct = budgetMode === 'economy'
    ? Math.max(1, limite.alertPct - 10)
    : limite.alertPct;
  const usoRequests = cota.limiteRequests > 0
    ? (cota.usadoRequests / cota.limiteRequests) * 100
    : 0;
  const usoTokens = cota.limiteTokens > 0
    ? (cota.usadoTokens / cota.limiteTokens) * 100
    : 0;
  const avisoOrcamento = Math.max(usoRequests, usoTokens) >= limiteAvisoPct || tetoTenant.aviso;

  let passosWorkflow = 0;
  let custoWorkflowCentavos: number | null = null;
  if (workflowRef !== null) {
    const registros = await tx.select({
      custo: usage.costInternalCents,
      erro: usage.primaryErrorCode,
    }).from(usage).where(and(
      eq(usage.tenantId, tenantId),
      eq(usage.workflowRef, workflowRef),
      gte(usage.createdAt, new Date(cota.ciclo.startsAt)),
    )).orderBy(desc(usage.createdAt));
    passosWorkflow = registros.length;
    const custos = registros
      .map((registro) => registro.custo)
      .filter((custo): custo is number => custo !== null);
    custoWorkflowCentavos = custos.length > 0
      ? custos.reduce((soma, custo) => soma + custo, 0)
      : null;

    const ultimoErro = registros[0]?.erro ?? null;
    const erroAnterior = registros[1]?.erro ?? null;
    const erroRepetido = (codigoErroAtual !== null && codigoErroAtual === ultimoErro)
      || (ultimoErro !== null && ultimoErro === erroAnterior);
    if (erroRepetido) {
      throw new AppError('QUOTA_EXCEEDED', 'O fluxo repetiu o mesmo erro; ciclo interrompido.', {
        motivo: 'BLOCKED_LOOP',
        tipo: 'ERRO_REPETIDO',
        workflowRef,
        primaryErrorCode: codigoErroAtual ?? ultimoErro,
      });
    }

    if (
      passosWorkflow >= limite.maxSteps
      || (custoWorkflowCentavos !== null && custoWorkflowCentavos >= limite.maxCostCents)
    ) {
      throw new AppError('QUOTA_EXCEEDED', 'O fluxo atingiu o limite de segurança contra loops.', {
        motivo: 'BLOCKED_LOOP',
        tipo: 'LIMITE_WORKFLOW',
        workflowRef,
        passosWorkflow,
        custoWorkflowCentavos,
        limitePassos: limite.maxSteps,
        limiteCustoCentavos: limite.maxCostCents,
        origemLimite: origem,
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
    limitePassosWorkflow: limite.maxSteps,
    limiteCustoWorkflowCentavos: limite.maxCostCents,
    limiteAvisoPct,
    origemLimite: origem,
    avisoOrcamento,
    budgetMode,
    degradacaoPermitida: tetoTenant.degradar || budgetMode !== 'strict_primary',
    tetoTenant,
  };
}
