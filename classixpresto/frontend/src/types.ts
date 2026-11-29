/** Formatos devolvidos pela API do CLASSIXPRESTO. Apresentação, sem regra de negócio. */

export type StatusDespesa =
  | 'draft' | 'pending' | 'approved' | 'rejected' | 'settled' | string;

export interface Politica {
  id: string;
  category: string;
  costCenter?: string | null;
  maxAutoApproveCents: number;
  firstApprover: string;
  secondApprover: string;
  secondThresholdCents: number;
  recipientEmail: string;
  createdAt?: string;
  updatedAt?: string;
  [chave: string]: unknown;
}

export interface Despesa {
  id: string;
  description: string;
  amountCents: number;
  currency: string;
  category: string;
  costCenter: string;
  spentAt: string;
  receiptKey: string;
  advanceId?: string | null;
  status: StatusDespesa;
  requiredApprover: string | null;
  actor?: string | null;
  parecer?: string | null;
  createdAt?: string;
  updatedAt?: string;
  [chave: string]: unknown;
}

export interface Adiantamento {
  id: string;
  collaboratorKey: string;
  amountCents: number;
  currency: string;
  balanceCents?: number;
  createdAt?: string;
  updatedAt?: string;
  [chave: string]: unknown;
}

export interface Fechamento {
  id: string;
  period: string;
  closesAt: string;
  status?: string;
  closedAt?: string | null;
  reopenedAt?: string | null;
  actor?: string | null;
  justification?: string | null;
  createdAt?: string;
  updatedAt?: string;
  [chave: string]: unknown;
}

export interface LoteContabil {
  id: string;
  period: string;
  totalCents: number;
  count: number;
  lines: unknown[];
  createdAt: string;
  [chave: string]: unknown;
}

/** Eventos são devolvidos pela API; o navegador nunca os infere. */
export interface EventoDespesa {
  type: string;
  actor?: string | null;
  createdAt: string;
  [chave: string]: unknown;
}

/** Capacidade executada de verdade: demo determinística do Core. */
export interface ResultadoAprovacao {
  id: string;
  status: string;
  actor?: string | null;
  parecer?: string | null;
  execution_id?: string;
  trace_id?: string;
  createdAt?: string;
  updatedAt?: string;
  [chave: string]: unknown;
}

export interface Saude {
  status: string;
  app: string;
}

export interface Contadores {
  despesas: number;
  pendencias: number;
  adiantamentos: number;
  lotes: number;
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
