/** Formatos devolvidos pela API do RCAFácil. Apresentação, sem regra de negócio. */

export type Etapa =
  | 'prospecting'
  | 'qualification'
  | 'proposal'
  | 'negotiation'
  | 'closed_won'
  | 'closed_lost';

export type StatusProposta =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'sent';

export interface Contato {
  id: string;
  name: string;
  email: string;
  kind: 'person' | 'organization';
  createdAt: string;
}

export interface Oportunidade {
  id: string;
  contactId: string;
  title: string;
  amountCents: number;
  stage: Etapa;
  probability: number;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface HistoricoEtapa {
  id: string;
  opportunityId: string;
  fromStage: Etapa | null;
  toStage: Etapa;
  actor: string;
  reason: string | null;
  createdAt: string;
}

export interface Atividade {
  id: string;
  opportunityId: string;
  kind: 'call' | 'meeting' | 'task';
  description: string;
  dueAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface Proposta {
  id: string;
  opportunityId: string;
  version: number;
  status: StatusProposta;
  content: string;
  approvedBy: string | null;
  approvedAt: string | null;
  sentExecutionId: string | null;
  sentTraceId: string | null;
  createdAt: string;
}

export interface Meta {
  id: string;
  ownerId: string;
  periodStart: string;
  periodEnd: string;
  targetCents: number;
  atingido_cents: number;
  percentual: number;
}

export interface Comissao {
  id: string;
  proposalId: string;
  opportunityId: string;
  ownerId: string;
  rateBps: number;
  amountCents: number;
  status: string;
  createdAt: string;
}

export interface Previsao {
  por_etapa: Array<{ stage: Etapa; quantidade: number; valorCents: number }>;
  total_cents: number;
}

export interface EnvioProposta {
  success: true;
  execution_id: string;
  trace_id: string;
  connector_version: string | null;
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
