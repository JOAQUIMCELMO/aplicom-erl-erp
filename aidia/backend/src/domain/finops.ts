import { sql } from 'drizzle-orm';
import type { TenantDb } from '../db/client.js';

export interface ItemFinops {
  appCode: string;
  taskType: string;
  totalRequests: number;
  totalWorkflows: number;
  activeProjects: number;
  sumTokens: number;
  weeklyCostBrl: number | null;
  mtdCostBrl: number | null;
  projectedMonthEndBrl: number | null;
  p95LatencyMs: number | null;
  retryCount: number;
  blockedCount: number;
}

export interface PainelFinops {
  periodo: 'ultimos_7_dias';
  itens: ItemFinops[];
  geradoEm: string | null;
  aviso: string;
}

interface LinhaView {
  app_code: string;
  task_type: string;
  total_requests: string;
  total_workflows: string;
  active_projects: string;
  sum_tokens: string;
  weekly_cost_brl: string | null;
  mtd_cost_brl: string | null;
  projected_month_end_brl: string | null;
  p95_latency_ms: string | null;
  retry_count: string;
  blocked_count: string;
  generated_at: Date | string | null;
}

function inteiro(valor: unknown): number {
  const numero = Number(valor ?? 0);
  return Number.isSafeInteger(numero) && numero >= 0 ? numero : 0;
}

function decimal(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

/**
 * A3: a view materializada não aplica RLS. O filtro por tenant é obrigatório
 * e explícito aqui; a role de runtime só tem SELECT na view.
 */
export async function painelFinopsSemanal(
  tx: TenantDb,
  tenantId: string,
): Promise<PainelFinops> {
  const resultado = await tx.execute(sql`
    SELECT
      app_code,
      task_type,
      total_requests::text,
      total_workflows::text,
      active_projects::text,
      sum_tokens::text,
      weekly_cost_brl::text,
      mtd_cost_brl::text,
      projected_month_end_brl::text,
      p95_latency_ms::text,
      retry_count::text,
      blocked_count::text,
      generated_at
    FROM mv_aidia_weekly_finops
    WHERE tenant_id = ${tenantId}
    ORDER BY weekly_cost_brl DESC NULLS LAST, app_code, task_type
  `);
  const linhas = (resultado as unknown as { rows: LinhaView[] }).rows;

  return {
    periodo: 'ultimos_7_dias',
    aviso: 'Valores financeiros são os devolvidos pelo Core. Custo não informado permanece sem valor.',
    geradoEm: linhas[0]?.generated_at instanceof Date
      ? linhas[0].generated_at.toISOString()
      : typeof linhas[0]?.generated_at === 'string'
        ? linhas[0].generated_at
        : null,
    itens: linhas.map((linha) => ({
      appCode: linha.app_code,
      taskType: linha.task_type,
      totalRequests: inteiro(linha.total_requests),
      totalWorkflows: inteiro(linha.total_workflows),
      activeProjects: inteiro(linha.active_projects),
      sumTokens: inteiro(linha.sum_tokens),
      weeklyCostBrl: decimal(linha.weekly_cost_brl),
      mtdCostBrl: decimal(linha.mtd_cost_brl),
      projectedMonthEndBrl: decimal(linha.projected_month_end_brl),
      p95LatencyMs: decimal(linha.p95_latency_ms),
      retryCount: inteiro(linha.retry_count),
      blockedCount: inteiro(linha.blocked_count),
    })),
  };
}
