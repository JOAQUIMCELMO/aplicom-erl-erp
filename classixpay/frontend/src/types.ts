/** Formatos devolvidos pela API do CLASSIXPAY. Apresentação, sem regra de negócio. */

export type StatusCobranca = 'pending_homologacao' | string;

export interface Cobranca {
  id: string;
  orderReference: string;
  idempotencyKey: string;
  amountCents: number;
  currency: string;
  dueDate: string;
  customerEmail: string;
  status: StatusCobranca;
  createdAt?: string;
  updatedAt?: string;
}

/** A execução só acontece pela capacidade email.send, demo determinística do Core. */
export interface ResultadoNotificacao {
  execution_id: string;
  trace_id: string;
  enviado: boolean;
}

export type CicloAssinatura = 'weekly' | 'monthly' | 'yearly';

export interface EventoAssinatura {
  type?: string;
  actor?: string;
  at?: string;
  createdAt?: string;
  [chave: string]: unknown;
}

export interface Assinatura {
  id: string;
  name: string;
  amountCents: number;
  currency: string;
  cycle: CicloAssinatura | string;
  status?: string;
  events?: EventoAssinatura[];
  createdAt?: string;
  updatedAt?: string;
}

export interface Reembolso {
  id: string;
  chargeId: string;
  amountCents: number;
  actor: string;
  reason: string;
  status?: string;
  createdAt?: string;
}

export interface Extrato {
  id?: string;
  chargeId: string;
  externalId: string;
  amountCents: number;
  currency: string;
  occurredAt: string;
}

export interface Revisao {
  id?: string;
  chargeId?: string;
  externalId?: string;
  amountCents?: number;
  expectedAmountCents?: number;
  differenceCents?: number;
  status?: string;
  reason?: string;
  [chave: string]: unknown;
}

export interface ResultadoConciliacao {
  analisados: number;
  divergencias: number;
}

export interface Disputa {
  id: string;
  chargeId: string;
  reason: string;
  evidence: string;
  responsible: string;
  deadline: string;
  status?: string;
  createdAt?: string;
}

export interface Saude {
  status: string;
  app: string;
}

export interface Contadores {
  cobrancas: number;
  assinaturas: number;
  reembolsos: number;
  disputas: number;
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
