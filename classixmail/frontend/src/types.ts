/** Formatos devolvidos pela API do CLASSIXMAIL. Apresentação, sem regra de negócio. */

export type StatusDominio = 'pending' | 'verified' | 'failed';

export type StatusTemplate = 'draft' | 'approved';

export type StatusCampanha =
  | 'draft' | 'scheduled' | 'sending' | 'sent' | 'cancelled';

export interface Caixa {
  id: string;
  name: string;
  address: string;
  createdAt?: string;
}

export interface Dominio {
  id: string;
  domain: string;
  status: StatusDominio | string;
  verified?: boolean;
  verifiedAt?: string | null;
  verifiedBy?: string | null;
  createdAt?: string;
}

export interface Template {
  id: string;
  name: string;
  subject: string;
  body: string;
  status: StatusTemplate | string;
  approved?: boolean;
  approvedBy?: string | null;
  approvedAt?: string | null;
  version?: number;
  createdAt?: string;
}

export interface Campanha {
  id: string;
  name: string;
  mailboxId: string;
  domainId: string;
  templateId: string;
  status: StatusCampanha | string;
  sent?: boolean;
  scheduledAt?: string | null;
  sentAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Envio {
  id?: string;
  campaignId: string;
  recipientId: string;
  recipient?: string | null;
  executionId?: string | null;
  traceId?: string | null;
  status?: string | null;
  createdAt?: string | null;
}

export interface Destinatario {
  id: string;
  campaignId: string;
  email: string;
  optOut?: boolean;
  optedOut?: boolean;
  optedOutAt?: string | null;
  createdAt?: string;
}

export interface ExecucaoEnvio {
  recipient_id: string;
  execution_id: string;
  trace_id: string;
}

export interface ResultadoEnvio {
  enviados: number;
  ignorados: number;
  executions: ExecucaoEnvio[];
}

export interface Saude {
  status: string;
  app: string;
}

export interface Contadores {
  caixas: number;
  dominiosVerificados: number;
  templatesAprovados: number;
  campanhasEnviadas: number;
}

export interface DetalheCampanha {
  campanha: Campanha;
  envios: Envio[];
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
