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

export interface ProtocoloControle {
  codigo: string;
  ordem: number;
  expansao: string;
  funcao: string;
  mecanismo: string;
  adaptacaoErl: string | null;
}

export interface PoliticaAtivacao {
  modo: string;
  ativacaoEspontanea: boolean;
  gatilhoObrigatorio: boolean;
  confirmacaoParaGravacao: boolean;
  eventosEncerradosSemModelo: boolean;
}

export interface PainelProtocolos {
  primario: string;
  ativacao?: PoliticaAtivacao;
  protocolos: readonly ProtocoloControle[];
}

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

export type AcaoLimite = 'block' | 'degrade_to_economy';

export interface LimiteTenant {
  id: string;
  tenantId: string;
  monthlyBudgetCents: number;
  alertPct: number;
  onLimitAction: AcaoLimite;
  createdAt: string;
  updatedAt: string;
}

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

export interface PainelLimites {
  limite: LimiteTenant | null;
  situacao: SituacaoTeto;
}
