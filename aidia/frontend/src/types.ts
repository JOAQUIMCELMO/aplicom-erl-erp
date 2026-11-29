export interface Plano {
  id: string;
  code: string;
  name: string;
  description: string;
  requestLimit: number;
  tokenLimit: number;
  priceCents: number;
  billingPeriod: 'mensal' | 'anual';
  active: boolean;
}

export interface Assinatura {
  id: string;
  planId: string;
  plano: Plano;
  pendingPlanId: string | null;
  planoPendente: Plano | null;
  status: 'ativa' | 'pausada' | 'cancelada';
  startsAt: string;
  renewsAt: string;
  effectiveChangeAt: string | null;
}

export interface Cota {
  id: string;
  projectId: string;
  requestLimit: number;
  tokenLimit: number;
}

export interface ItemConsumo {
  projectId: string;
  capability: string;
  requisicoes: number;
  tokens: number;
  custoInternoCentavos: number | null;
  cobrancaAlocadaCentavos: number | null;
  limiteRequisicoes: number | null;
  limiteTokens: number | null;
}

export interface Relatorio {
  periodo: { de: string; ate: string };
  plano: string | null;
  totals: {
    requisicoes: number;
    tokens: number;
    custoInternoCentavos: number | null;
    cobrancaAlocadaCentavos: number | null;
  };
  itens: ItemConsumo[];
}

export interface ItemPainelFinops {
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
  itens: ItemPainelFinops[];
  geradoEm: string | null;
  aviso: string;
}

export interface ModelosPublicados {
  modelos: readonly { code: string; status: string }[];
  situacao: string;
  motivo: string;
}
