import { z } from 'zod';

/**
 * Contrato universal do outbox síncrono de `email.send`.
 *
 * O evento é gravado antes do efeito externo, na mesma transação do estado do
 * aplicativo. A publicação acontece no mesmo request; falha do Core preserva a
 * semântica fail-closed (rollback local e nenhuma transição de domínio).
 * Nenhum tenant, segredo ou estado fica no Vision; cada aplicativo persiste o
 * registro na sua própria tabela, com RLS por `tenant_id`.
 */
export const OUTBOX_EMAIL_EVENTO = 'email.send' as const;

export const OUTBOX_EMAIL_STATUS = {
  pendente: 'pendente',
  publicado: 'publicado',
  falhou: 'falhou',
} as const;

export type OutboxEmailStatus =
  (typeof OUTBOX_EMAIL_STATUS)[keyof typeof OUTBOX_EMAIL_STATUS];

export const outboxEmailChaveSchema = z.object({
  tenantId: z.uuid(),
  aggregateType: z.string().min(1).max(64).regex(/^[a-z][a-z0-9_]*$/),
  aggregateId: z.string().min(1).max(256),
  evento: z.literal(OUTBOX_EMAIL_EVENTO),
}).strict();

export type ChaveOutboxEmail = z.infer<typeof outboxEmailChaveSchema>;

/** Chave determinística: repetição do fluxo reaproveita a mesma execução. */
export function chaveOutboxEmail(params: ChaveOutboxEmail): string {
  const dados = outboxEmailChaveSchema.parse(params);
  return `outbox:${dados.tenantId}:${dados.aggregateType}:${dados.aggregateId}:${dados.evento}`;
}

export interface RegistroOutboxEmail extends ChaveOutboxEmail {
  idempotencyKey: string;
  status: OutboxEmailStatus;
  criadoEm: Date;
  publicadoEm?: Date;
  falhadoEm?: Date;
  erro?: string;
  executionId?: string;
  traceId?: string;
  connectorVersion?: string | null;
}

export function criarRegistroOutboxEmail(
  params: ChaveOutboxEmail,
  criadoEm: Date = new Date(),
): RegistroOutboxEmail {
  const dados = outboxEmailChaveSchema.parse(params);
  return {
    ...dados,
    idempotencyKey: chaveOutboxEmail(dados),
    status: OUTBOX_EMAIL_STATUS.pendente,
    criadoEm,
  };
}

export interface ExecucaoEmail {
  execution_id: string;
  trace_id: string;
  connector_version?: string | null;
}

export function registroPublicado(
  registro: RegistroOutboxEmail,
  execucao: ExecucaoEmail,
  publicadoEm: Date = new Date(),
): RegistroOutboxEmail {
  return {
    ...registro,
    status: OUTBOX_EMAIL_STATUS.publicado,
    publicadoEm,
    executionId: execucao.execution_id,
    traceId: execucao.trace_id,
    connectorVersion: execucao.connector_version ?? null,
  };
}

export function registroFalhado(
  registro: RegistroOutboxEmail,
  motivo: string,
  falhadoEm: Date = new Date(),
): RegistroOutboxEmail {
  return {
    ...registro,
    status: OUTBOX_EMAIL_STATUS.falhou,
    falhadoEm,
    erro: motivo.slice(0, 500),
  };
}
