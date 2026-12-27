import type { EnvioEmailResultado } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import { notifications } from '../db/schema.js';
import { uuidv7 } from 'uuidv7';
import { and, asc, eq } from 'drizzle-orm';

export interface NotificacaoResposta {
  executionId: string;
  traceId: string;
  connectorVersion: string | null;
  idempotencyKey: string;
}

export async function registrarNotificacao(
  tx: TenantDb,
  params: {
    tenantId: string;
    deliveryId: string;
    recipient: string;
    idempotencyKey: string;
    envio: EnvioEmailResultado;
  },
): Promise<void> {
  await tx.insert(notifications).values({
    id: uuidv7(),
    tenantId: params.tenantId,
    deliveryId: params.deliveryId,
    recipient: params.recipient,
    executionId: params.envio.execution_id,
    traceId: params.envio.trace_id,
    connectorVersion: params.envio.connector_version,
    idempotencyKey: params.idempotencyKey,
  });
}

export async function notificacoesDaEntrega(
  tx: TenantDb, tenantId: string, deliveryId: string,
): Promise<NotificacaoResposta[]> {
  const linhas = await tx.select().from(notifications).where(and(
    eq(notifications.tenantId, tenantId), eq(notifications.deliveryId, deliveryId),
  )).orderBy(asc(notifications.createdAt));
  return linhas.map((linha) => ({
    executionId: linha.executionId,
    traceId: linha.traceId,
    connectorVersion: linha.connectorVersion,
    idempotencyKey: linha.idempotencyKey,
  }));
}

export async function listarNotificacoes(tenantId: string) {
  return withTenant(tenantId, (tx) => tx.select().from(notifications)
    .where(eq(notifications.tenantId, tenantId)));
}
