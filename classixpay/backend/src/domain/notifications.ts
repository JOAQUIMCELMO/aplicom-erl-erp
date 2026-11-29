import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { enviarEmail } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import { notifications } from '../db/schema.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { buscarCobranca } from './charges.js';

export interface ResultadoNotificacao {
  execution_id: string;
  trace_id: string;
  enviado: true;
}

function chaveNotificacao(chargeId: string): string {
  return `classixpay-${chargeId}-notify`;
}

async function buscarNotificacao(
  tx: TenantDb,
  tenantId: string,
  idempotencyKey: string,
) {
  const [registro] = await tx
    .select()
    .from(notifications)
    .where(and(
      eq(notifications.tenantId, tenantId),
      eq(notifications.idempotencyKey, idempotencyKey),
    ))
    .limit(1);
  return registro;
}

/**
 * RF-PAY-002/008: o único envio real permitido aqui é `email.send` via Core.
 * A chave é determinística por cobrança e o registro local reaproveita a
 * execução, sem duplicar linha nem chamar o Core novamente na repetição.
 */
export async function notificarCobranca(
  tenantId: string,
  chargeId: string,
  traceId: string,
  mensagem?: string,
): Promise<ResultadoNotificacao> {
  const dados = await withTenant(tenantId, async (tx) => {
    const cobranca = await buscarCobranca(tx, tenantId, chargeId);
    const idempotencyKey = chaveNotificacao(chargeId);
    const registro = await buscarNotificacao(tx, tenantId, idempotencyKey);
    return { cobranca, idempotencyKey, registro };
  });

  if (dados.registro) {
    return {
      execution_id: dados.registro.executionId,
      trace_id: dados.registro.traceId,
      enviado: true,
    };
  }

  const envio = await publicarEmailComOutbox({
    tenantId,
    aggregateType: 'notifications',
    aggregateId: chargeId,
    recipient: dados.cobranca.customerEmail,
    subject: `Aviso de cobrança ${dados.cobranca.orderReference}`,
    message: mensagem?.trim()
      || `Aviso sobre a cobrança ${dados.cobranca.orderReference}.`,
    idempotencyKey: dados.idempotencyKey,
    traceId,
  }, enviarEmail);

  await withTenant(tenantId, (tx) => tx.insert(notifications).values({
    id: uuidv7(),
    tenantId,
    chargeId,
    idempotencyKey: dados.idempotencyKey,
    executionId: envio.execution_id,
    traceId: envio.trace_id,
    connectorVersion: envio.connector_version,
  }).onConflictDoNothing().returning());

  const registro = await withTenant(
    tenantId, (tx) => buscarNotificacao(tx, tenantId, dados.idempotencyKey),
  );
  if (!registro) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar a notificação.');
  }

  return {
    execution_id: registro.executionId,
    trace_id: registro.traceId,
    enviado: true,
  };
}

export async function listarNotificacoes(
  tx: TenantDb,
  tenantId: string,
  chargeId: string,
) {
  return tx
    .select()
    .from(notifications)
    .where(and(
      eq(notifications.tenantId, tenantId),
      eq(notifications.chargeId, chargeId),
    ));
}
