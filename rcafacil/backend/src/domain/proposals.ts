import { and, desc, eq, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant } from '../db/client.js';
import { proposals } from '../db/schema.js';
import { enviarEmail, type EnvioEmailResultado } from '../core/client.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { buscarContato } from './contacts.js';
import { buscarOportunidade } from './opportunities.js';
import type { TenantDb } from '../db/client.js';

export async function buscarProposta(
  tx: TenantDb,
  tenantId: string,
  proposalId: string,
) {
  const [proposta] = await tx
    .select()
    .from(proposals)
    .where(and(eq(proposals.tenantId, tenantId), eq(proposals.id, proposalId)))
    .limit(1);
  if (!proposta) throw new AppError('NOT_FOUND', 'Proposta não encontrada.');
  return proposta;
}

export async function criarProposta(
  tx: TenantDb,
  tenantId: string,
  opportunityId: string,
  content: string,
) {
  await buscarOportunidade(tx, tenantId, opportunityId);
  const [maximo] = await tx.select({
    valor: sql<number>`coalesce(max(${proposals.version}), 0)`,
  }).from(proposals).where(
    and(eq(proposals.tenantId, tenantId), eq(proposals.opportunityId, opportunityId)),
  );

  const [proposta] = await tx.insert(proposals).values({
    id: uuidv7(),
    tenantId,
    opportunityId,
    version: Number(maximo?.valor ?? 0) + 1,
    status: 'draft',
    content: content.trim(),
  }).returning();
  return proposta;
}

export async function listarPropostas(
  tx: TenantDb,
  tenantId: string,
  opportunityId: string,
) {
  await buscarOportunidade(tx, tenantId, opportunityId);
  return tx
    .select()
    .from(proposals)
    .where(
      and(eq(proposals.tenantId, tenantId), eq(proposals.opportunityId, opportunityId)),
    )
    .orderBy(desc(proposals.version));
}

export async function transicionarProposta(
  tx: TenantDb,
  tenantId: string,
  proposalId: string,
  de: string,
  para: string,
  actor?: string,
) {
  const proposta = await buscarProposta(tx, tenantId, proposalId);
  if (proposta.status !== de) {
    throw new AppError(
      'INVALID_REQUEST',
      `Transição inválida: a proposta está em ${proposta.status}.`,
    );
  }
  const [atualizada] = await tx.update(proposals).set({
    status: para,
    ...(para === 'approved'
      ? { approvedBy: actor ?? null, approvedAt: new Date() }
      : {}),
  }).where(and(eq(proposals.tenantId, tenantId), eq(proposals.id, proposalId)))
    .returning();
  return atualizada;
}

/**
 * RF-RCAFACIL-005 / CA-RCAFACIL-003. O e-mail é sempre pedido ao Core; o RCAFácil recebe de
 * volta execution_id e trace_id. Chave de idempotência é determinística por
 * proposta e versão, então uma repetição não gera segundo envio.
 */
export async function enviarProposta(
  tenantId: string,
  proposalId: string,
  traceId: string,
): Promise<EnvioEmailResultado> {
  const dados = await withTenant(tenantId, async (tx) => {
    const proposta = await buscarProposta(tx, tenantId, proposalId);
    if (proposta.status === 'sent' && proposta.sentExecutionId) {
      return {
        jaEnviada: true as const,
        resultado: {
          execution_id: proposta.sentExecutionId,
          trace_id: proposta.sentTraceId ?? traceId,
          connector_version: null,
        },
      };
    }
    if (proposta.status !== 'approved') {
      throw new AppError(
        'INVALID_REQUEST',
        'Somente proposta aprovada internamente pode ser enviada.',
      );
    }
    const oportunidade = await buscarOportunidade(
      tx, tenantId, proposta.opportunityId,
    );
    const contato = await buscarContato(tx, tenantId, oportunidade.contactId);
    return {
      jaEnviada: false as const,
      proposta,
      oportunidade,
      contato,
    };
  });

  if (dados.jaEnviada) return dados.resultado;

  const envio = await publicarEmailComOutbox({
    tenantId,
    aggregateType: 'proposals',
    aggregateId: proposalId,
    recipient: dados.contato.email,
    subject: `Proposta comercial: ${dados.oportunidade.title}`,
    message: `Proposta v${dados.proposta.version} — ${dados.oportunidade.title}\n\n${dados.proposta.content}`,
    idempotencyKey: `rcafacil-${dados.proposta.id}-v${dados.proposta.version}-send`,
    traceId,
  }, enviarEmail);

  await withTenant(tenantId, async (tx) => {
    await tx.update(proposals).set({
      status: 'sent',
      sentExecutionId: envio.execution_id,
      sentTraceId: envio.trace_id,
    }).where(
      and(eq(proposals.tenantId, tenantId), eq(proposals.id, proposalId)),
    );
  });

  return {
    execution_id: envio.execution_id,
    trace_id: envio.trace_id,
    connector_version: envio.connector_version ?? null,
  };
}
