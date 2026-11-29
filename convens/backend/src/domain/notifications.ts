import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { enviarEmail } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import { notifications } from '../db/schema.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { buscarContato } from './contacts.js';
import { buscarConversa } from './conversations.js';

export interface ResultadoNotificacao {
  execution_id: string;
  trace_id: string;
  enviado: true;
}

function chaveNotificacao(conversationId: string): string {
  return `convens-${conversationId}-notify`;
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
 * Único envio real permitido aqui é `email.send` via Core. A chave é
 * determinística por conversa e o registro local reaproveita a execução, sem
 * duplicar linha nem chamar o Core novamente na repetição.
 */
export async function notificarConversa(
  tenantId: string,
  conversationId: string,
  traceId: string,
  mensagem?: string,
): Promise<ResultadoNotificacao> {
  const dados = await withTenant(tenantId, async (tx) => {
    const conversa = await buscarConversa(tx, tenantId, conversationId);
    const contato = await buscarContato(tx, tenantId, conversa.contactId);
    const idempotencyKey = chaveNotificacao(conversationId);
    const registro = await buscarNotificacao(tx, tenantId, idempotencyKey);
    return { conversa, contato, idempotencyKey, registro };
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
    aggregateId: conversationId,
    recipient: dados.contato.email,
    subject: `Aviso da conversa ${dados.conversa.assunto}`,
    message: mensagem?.trim()
      || `Aviso sobre a conversa ${dados.conversa.assunto}.`,
    idempotencyKey: dados.idempotencyKey,
    traceId,
  }, enviarEmail);

  await withTenant(tenantId, (tx) => tx.insert(notifications).values({
    id: uuidv7(),
    tenantId,
    conversationId,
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
