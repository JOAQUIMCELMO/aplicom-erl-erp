import {
  OUTBOX_EMAIL_EVENTO, OUTBOX_EMAIL_STATUS, chaveOutboxEmail,
  criarRegistroOutboxEmail, registroFalhado, registroPublicado,
  type ExecucaoEmail,
} from '@aplicom/base';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { withTenant } from '../db/client.js';
import { emailOutbox } from '../db/schema.js';

export interface ParamsOutboxEmail {
  tenantId: string;
  aggregateType: string;
  aggregateId: string;
  recipient: string;
  subject: string;
  message: string;
  traceId: string;
  /** Chave legada do fluxo, preservada para compatibilidade de replay. */
  idempotencyKey?: string;
}

export type EnviarEmail = (params: {
  recipient: string;
  subject: string;
  message: string;
  idempotencyKey: string;
  traceId: string;
}) => Promise<ExecucaoEmail>;

/**
 * Outbox síncrono: o evento é registrado antes do efeito externo e a
 * publicação acontece no mesmo request. Falha do Core marca `falhou` e propaga
 * o erro, preservando o fail-closed e a transição de domínio intacta.
 */
export async function publicarEmailComOutbox(
  params: ParamsOutboxEmail,
  enviar: EnviarEmail,
): Promise<ExecucaoEmail> {
  const registro = {
    ...criarRegistroOutboxEmail({
      tenantId: params.tenantId,
      aggregateType: params.aggregateType,
      aggregateId: params.aggregateId,
      evento: OUTBOX_EMAIL_EVENTO,
    }),
    idempotencyKey: params.idempotencyKey
      ?? chaveOutboxEmail({
        tenantId: params.tenantId,
        aggregateType: params.aggregateType,
        aggregateId: params.aggregateId,
        evento: OUTBOX_EMAIL_EVENTO,
      }),
  };

  await withTenant(params.tenantId, (tx) => tx.insert(emailOutbox).values({
    id: randomUUID(),
    tenantId: params.tenantId,
    aggregateType: params.aggregateType,
    aggregateId: params.aggregateId,
    evento: OUTBOX_EMAIL_EVENTO,
    idempotencyKey: registro.idempotencyKey,
    status: OUTBOX_EMAIL_STATUS.pendente,
  }).onConflictDoNothing().returning());

  try {
    const envio = await enviar({
      recipient: params.recipient,
      subject: params.subject,
      message: params.message,
      idempotencyKey: registro.idempotencyKey,
      traceId: params.traceId,
    });
    const publicado = registroPublicado(registro, envio);
    await withTenant(params.tenantId, (tx) => tx.update(emailOutbox).set({
      status: publicado.status,
      executionId: publicado.executionId,
      traceId: publicado.traceId,
      connectorVersion: publicado.connectorVersion ?? null,
      updatedAt: publicado.publicadoEm,
    }).where(eq(emailOutbox.idempotencyKey, registro.idempotencyKey)));
    return envio;
  } catch (erro) {
    const falhado = registroFalhado(registro, String(erro));
    await withTenant(params.tenantId, (tx) => tx.update(emailOutbox).set({
      status: falhado.status,
      erro: falhado.erro,
      updatedAt: falhado.falhadoEm,
    }).where(eq(emailOutbox.idempotencyKey, registro.idempotencyKey)));
    throw erro;
  }
}

export { chaveOutboxEmail };
