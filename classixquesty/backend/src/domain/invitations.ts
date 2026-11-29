import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { enviarEmail } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import { invitations } from '../db/schema.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { buscarFormulario } from './forms.js';

export interface ResultadoConvite {
  execution_id: string;
  trace_id: string;
  enviado: true;
  participantKey: string;
}

/** Chave determinística e restrita ao tenant pelo índice único local. */
function chaveIdempotencia(formId: string, email: string): string {
  return `classixquesty-${formId}-invite-${email}`;
}

function hashParticipante(valor: string): string {
  return createHash('sha256').update(valor).digest('hex');
}

async function buscarConvite(
  tx: TenantDb,
  tenantId: string,
  idempotencyKey: string,
) {
  const [registro] = await tx.select().from(invitations)
    .where(and(
      eq(invitations.tenantId, tenantId),
      eq(invitations.idempotencyKey, idempotencyKey),
    ))
    .limit(1);
  return registro;
}

/**
 * Único envio real permitido aqui é `email.send` via Core. O evento é
 * registrado no outbox antes da chamada; a chave é determinística por
 * formulário e e-mail e o registro local reaproveita a execução, sem duplicar
 * linha nem chamar o Core novamente na repetição.
 */
export async function convidarParticipante(
  tenantId: string,
  formId: string,
  email: string,
  mensagem: string | undefined,
  traceId: string,
): Promise<ResultadoConvite> {
  const dados = await withTenant(tenantId, async (tx) => {
    const form = await buscarFormulario(tx, tenantId, formId);
    if (form.status !== 'published') {
      throw new AppError(
        'INVALID_REQUEST',
        'Somente um formulário publicado pode receber convites.',
      );
    }
    const endereco = email.trim().toLowerCase();
    const idempotencyKey = chaveIdempotencia(formId, endereco);
    const registro = await buscarConvite(tx, tenantId, idempotencyKey);
    return {
      title: form.title,
      endereco,
      idempotencyKey,
      participantKey: hashParticipante(endereco),
      registro,
    };
  });

  if (dados.registro) {
    return {
      execution_id: dados.registro.executionId,
      trace_id: dados.registro.traceId,
      enviado: true,
      participantKey: dados.registro.participantKey,
    };
  }

  const envio = await publicarEmailComOutbox({
    tenantId,
    aggregateType: 'invitations',
    aggregateId: formId,
    recipient: dados.endereco,
    subject: `Convite para a pesquisa ${dados.title}`,
    message: mensagem?.trim()
      || `Você foi convidado a responder a pesquisa ${dados.title}.`,
    idempotencyKey: dados.idempotencyKey,
    traceId,
  }, enviarEmail);

  await withTenant(tenantId, (tx) => tx.insert(invitations).values({
    id: uuidv7(),
    tenantId,
    formId,
    email: dados.endereco,
    participantKey: dados.participantKey,
    idempotencyKey: dados.idempotencyKey,
    executionId: envio.execution_id,
    traceId: envio.trace_id,
    connectorVersion: envio.connector_version ?? null,
  }).onConflictDoNothing().returning());

  const registro = await withTenant(
    tenantId, (tx) => buscarConvite(tx, tenantId, dados.idempotencyKey),
  );
  if (!registro) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar o convite.');
  }

  return {
    execution_id: registro.executionId,
    trace_id: registro.traceId,
    enviado: true,
    participantKey: registro.participantKey,
  };
}
