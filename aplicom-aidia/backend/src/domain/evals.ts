import { and, desc, gte, lt } from 'drizzle-orm';
import { config } from '../config.js';
import type { TenantDb } from '../db/client.js';
import { usage } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface ItemEval {
  appCode: string;
  taskType: string;
  totalRequests: number;
  totalErros: number;
  totalRetries: number;
  latenciaP95Ms: number | null;
  qualidadeMedia: number | null;
  amostrasQualidade: number;
  situacao: 'sem_qualidade' | 'estavel' | 'drift';
}

export interface ExecucaoEval {
  executionId: string;
  appCode: string;
  taskType: string;
  latencyMs: number | null;
  falha: boolean;
  attempt: number;
  qualityScore: number | null;
  createdAt: string;
}

export interface PainelEvals {
  periodo: { de: string; ate: string };
  limiteQualidade: number;
  itens: ItemEval[];
  execucoes: ExecucaoEval[];
  aviso: string;
}

const MAX_PERIODO_DIAS = 366;
const MAX_EXECUCOES = 50;

function p95(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const indice = Math.max(0, Math.ceil(ordenados.length * 0.95) - 1);
  return ordenados[indice]!;
}

function media(valores: number[]): number | null {
  if (valores.length === 0) return null;
  return Math.round((valores.reduce((soma, valor) => soma + valor, 0) / valores.length) * 100) / 100;
}

/**
 * A4: eval e drift por app_code + task_type. Cada linha permanece ligada ao
 * execution_id do Core; quality_score é exibido somente quando informado.
 */
export async function painelEvals(
  tx: TenantDb,
  tenantId: string,
  de: Date,
  ate: Date,
  agora = new Date(),
): Promise<PainelEvals> {
  const dias = (ate.getTime() - de.getTime()) / 86_400_000;
  if (!Number.isFinite(dias) || dias <= 0 || dias > MAX_PERIODO_DIAS || ate.getTime() > agora.getTime() + 86_400_000) {
    throw new AppError('INVALID_REQUEST', 'Período inválido para avaliações.', {
      maxDias: MAX_PERIODO_DIAS,
    });
  }

  const registros = await tx.select().from(usage).where(and(
    gte(usage.createdAt, de),
    lt(usage.createdAt, ate),
  )).orderBy(desc(usage.createdAt));

  const mapa = new Map<string, {
    totalRequests: number;
    totalErros: number;
    totalRetries: number;
    latencias: number[];
    qualidades: number[];
  }>();

  for (const registro of registros) {
    const appCode = registro.originAppCode ?? 'APLICOM_AIDIA';
    const taskType = registro.taskType ?? registro.capability;
    const chave = `${appCode}|${taskType}`;
    const item = mapa.get(chave) ?? {
      totalRequests: 0, totalErros: 0, totalRetries: 0, latencias: [], qualidades: [],
    };
    item.totalRequests += 1;
    if (registro.primaryErrorCode !== null) item.totalErros += 1;
    if (registro.attempt > 0) item.totalRetries += 1;
    if (registro.latencyMs !== null) item.latencias.push(registro.latencyMs);
    if (registro.qualityScore !== null) item.qualidades.push(registro.qualityScore);
    mapa.set(chave, item);
  }

  const itens: ItemEval[] = [...mapa.entries()].map(([chave, item]): ItemEval => {
    const [appCode, taskType] = chave.split('|');
    const qualidadeMedia = media(item.qualidades);
    const situacao: ItemEval['situacao'] = qualidadeMedia === null
      ? 'sem_qualidade'
      : qualidadeMedia < config.qualityMinScore ? 'drift' : 'estavel';
    return {
      appCode: appCode!,
      taskType: taskType!,
      totalRequests: item.totalRequests,
      totalErros: item.totalErros,
      totalRetries: item.totalRetries,
      latenciaP95Ms: p95(item.latencias),
      qualidadeMedia,
      amostrasQualidade: item.qualidades.length,
      situacao,
    };
  }).sort((a, b) => a.appCode.localeCompare(b.appCode) || a.taskType.localeCompare(b.taskType));

  const execucoes: ExecucaoEval[] = registros.slice(0, MAX_EXECUCOES).map((registro) => ({
    executionId: registro.executionId,
    appCode: registro.originAppCode ?? 'APLICOM_AIDIA',
    taskType: registro.taskType ?? registro.capability,
    latencyMs: registro.latencyMs,
    falha: registro.primaryErrorCode !== null,
    attempt: registro.attempt,
    qualityScore: registro.qualityScore,
    createdAt: registro.createdAt.toISOString(),
  }));

  return {
    periodo: { de: de.toISOString(), ate: ate.toISOString() },
    limiteQualidade: config.qualityMinScore,
    itens,
    execucoes,
    aviso: 'quality_score e latência são informados pelo Core; ausência permanece sem valor.',
  };
}
