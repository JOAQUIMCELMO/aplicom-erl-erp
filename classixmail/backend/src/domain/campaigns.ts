import { and, asc, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { enviarEmail } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import {
  campaigns, domains, recipients, sends, templates,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { buscarCaixa } from './mailboxes.js';
import { buscarDominio } from './domains.js';
import { buscarTemplate } from './templates.js';

export interface NovaCampanha {
  name: string;
  mailboxId: string;
  domainId: string;
  templateId: string;
  recipients: string[];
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

function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function criarCampanha(
  tx: TenantDb,
  tenantId: string,
  input: NovaCampanha,
) {
  await buscarCaixa(tx, tenantId, input.mailboxId);
  await buscarDominio(tx, tenantId, input.domainId);
  await buscarTemplate(tx, tenantId, input.templateId);

  const [campanha] = await tx.insert(campaigns).values({
    id: uuidv7(),
    tenantId,
    mailboxId: input.mailboxId,
    domainId: input.domainId,
    templateId: input.templateId,
    name: input.name.trim(),
    status: 'draft',
  }).returning();

  const emails = [...new Set(input.recipients.map(normalizarEmail))];
  await tx.insert(recipients).values(emails.map((email) => ({
    id: uuidv7(),
    tenantId,
    campaignId: campanha.id,
    email,
  })));
  return campanha;
}

export async function listarCampanhas(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(campaigns)
    .where(eq(campaigns.tenantId, tenantId))
    .orderBy(desc(campaigns.createdAt));
}

export async function buscarCampanha(
  tx: TenantDb,
  tenantId: string,
  campaignId: string,
) {
  const [campanha] = await tx
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.tenantId, tenantId), eq(campaigns.id, campaignId)))
    .limit(1);
  if (!campanha) throw new AppError('NOT_FOUND', 'Campanha não encontrada.');
  return campanha;
}

export async function agendarCampanha(
  tx: TenantDb,
  tenantId: string,
  campaignId: string,
) {
  const campanha = await buscarCampanha(tx, tenantId, campaignId);
  if (campanha.status !== 'draft') {
    throw new AppError(
      'INVALID_REQUEST',
      `Transição inválida: a campanha está em ${campanha.status}.`,
    );
  }

  const dominio = await buscarDominio(tx, tenantId, campanha.domainId);
  if (dominio.status !== 'verified') {
    throw new AppError('INVALID_REQUEST', 'Domínio ainda não verificado internamente.');
  }
  const template = await buscarTemplate(tx, tenantId, campanha.templateId);
  if (template.status !== 'approved') {
    throw new AppError('INVALID_REQUEST', 'Template ainda não aprovado internamente.');
  }

  const [atualizada] = await tx.update(campaigns).set({
    status: 'scheduled',
    updatedAt: new Date(),
  }).where(and(eq(campaigns.tenantId, tenantId), eq(campaigns.id, campaignId)))
    .returning();
  return atualizada;
}

export async function listarDestinatarios(
  tx: TenantDb,
  tenantId: string,
  campaignId: string,
) {
  await buscarCampanha(tx, tenantId, campaignId);
  return tx
    .select()
    .from(recipients)
    .where(and(eq(recipients.tenantId, tenantId), eq(recipients.campaignId, campaignId)))
    .orderBy(asc(recipients.createdAt));
}

export async function marcarOptOut(
  tx: TenantDb,
  tenantId: string,
  recipientId: string,
) {
  const [destinatario] = await tx
    .select()
    .from(recipients)
    .where(and(eq(recipients.tenantId, tenantId), eq(recipients.id, recipientId)))
    .limit(1);
  if (!destinatario) {
    throw new AppError('NOT_FOUND', 'Destinatário não encontrado.');
  }
  if (destinatario.optOut) return destinatario;

  const [atualizado] = await tx.update(recipients).set({ optOut: true })
    .where(and(eq(recipients.tenantId, tenantId), eq(recipients.id, recipientId)))
    .returning();
  return atualizado;
}

export async function listarEnvios(
  tx: TenantDb,
  tenantId: string,
  campaignId: string,
) {
  await buscarCampanha(tx, tenantId, campaignId);
  return tx
    .select()
    .from(sends)
    .where(and(eq(sends.tenantId, tenantId), eq(sends.campaignId, campaignId)))
    .orderBy(asc(sends.createdAt));
}

/** RF-MAI-004/005/008: envio somente via Core, com idempotência por destinatário. */
export async function enviarCampanha(
  tenantId: string,
  campaignId: string,
  traceId: string,
): Promise<ResultadoEnvio> {
  const dados = await withTenant(tenantId, async (tx) => {
    const campanha = await buscarCampanha(tx, tenantId, campaignId);
    const dominio = await buscarDominio(tx, tenantId, campanha.domainId);
    const template = await buscarTemplate(tx, tenantId, campanha.templateId);
    const destinatarios = await tx
      .select()
      .from(recipients)
      .where(and(eq(recipients.tenantId, tenantId), eq(recipients.campaignId, campaignId)))
      .orderBy(asc(recipients.createdAt));
    const registros = await tx
      .select()
      .from(sends)
      .where(and(eq(sends.tenantId, tenantId), eq(sends.campaignId, campaignId)))
      .orderBy(asc(sends.createdAt));
    return { campanha, dominio, template, destinatarios, registros };
  });

  if (dados.campanha.status !== 'sent') {
    if (dados.dominio.status !== 'verified') {
      throw new AppError('INVALID_REQUEST', 'Domínio ainda não verificado internamente.');
    }
    if (dados.template.status !== 'approved') {
      throw new AppError('INVALID_REQUEST', 'Template ainda não aprovado internamente.');
    }
    if (!['draft', 'scheduled'].includes(dados.campanha.status)) {
      throw new AppError(
        'INVALID_REQUEST',
        `Transição inválida: a campanha está em ${dados.campanha.status}.`,
      );
    }
  }

  const jaEnviados = new Set(dados.registros.map((registro) => registro.recipientId));
  const elegiveis = dados.destinatarios.filter((destinatario) => !destinatario.optOut);
  const pendentes = elegiveis.filter((destinatario) => !jaEnviados.has(destinatario.id));

  for (const destinatario of pendentes) {
    const idempotencyKey = `classixmail-${campaignId}-${destinatario.id}-send`;
    const envio = await publicarEmailComOutbox({
      tenantId,
      aggregateType: 'campaigns',
      aggregateId: campaignId,
      recipient: destinatario.email,
      subject: dados.template.subject,
      message: dados.template.body,
      idempotencyKey,
      traceId,
    }, enviarEmail);

    await withTenant(tenantId, (tx) => tx.insert(sends).values({
      id: uuidv7(),
      tenantId,
      campaignId,
      recipientId: destinatario.id,
      idempotencyKey,
      executionId: envio.execution_id,
      traceId: envio.trace_id,
      connectorVersion: envio.connector_version,
    }).onConflictDoNothing().returning());
  }

  if (dados.campanha.status !== 'sent') {
    await withTenant(tenantId, (tx) => tx.update(campaigns).set({
      status: 'sent',
      updatedAt: new Date(),
    }).where(
      and(eq(campaigns.tenantId, tenantId), eq(campaigns.id, campaignId)),
    ));
  }

  const registrosFinais = await withTenant(
    tenantId, (tx) => listarEnvios(tx, tenantId, campaignId),
  );

  return {
    enviados: registrosFinais.length,
    ignorados: dados.destinatarios.length - elegiveis.length,
    executions: registrosFinais.map((registro) => ({
      recipient_id: registro.recipientId,
      execution_id: registro.executionId,
      trace_id: registro.traceId,
    })),
  };
}
