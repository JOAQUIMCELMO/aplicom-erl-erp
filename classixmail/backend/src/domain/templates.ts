import { and, desc, eq, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { templates } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovoTemplate {
  name: string;
  subject: string;
  body: string;
}

export async function criarTemplate(
  tx: TenantDb,
  tenantId: string,
  input: NovoTemplate,
) {
  const [maximo] = await tx.select({
    valor: sql<number>`coalesce(max(${templates.version}), 0)`,
  }).from(templates).where(
    and(eq(templates.tenantId, tenantId), eq(templates.name, input.name.trim())),
  );

  const [template] = await tx.insert(templates).values({
    id: uuidv7(),
    tenantId,
    name: input.name.trim(),
    subject: input.subject.trim(),
    body: input.body,
    version: Number(maximo?.valor ?? 0) + 1,
    status: 'draft',
  }).returning();
  return template;
}

export async function listarTemplates(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(templates)
    .where(eq(templates.tenantId, tenantId))
    .orderBy(desc(templates.createdAt));
}

export async function buscarTemplate(
  tx: TenantDb,
  tenantId: string,
  templateId: string,
) {
  const [template] = await tx
    .select()
    .from(templates)
    .where(and(eq(templates.tenantId, tenantId), eq(templates.id, templateId)))
    .limit(1);
  if (!template) throw new AppError('NOT_FOUND', 'Template não encontrado.');
  return template;
}

/** Aprovação interna: grava quem aprovou e quando. Nenhum provedor é consultado. */
export async function aprovarTemplate(
  tx: TenantDb,
  tenantId: string,
  templateId: string,
  actor: string,
) {
  const template = await buscarTemplate(tx, tenantId, templateId);
  if (template.status === 'approved') return template;
  if (template.status !== 'draft') {
    throw new AppError('INVALID_REQUEST', 'Template não pode ser aprovado.');
  }

  const [atualizado] = await tx.update(templates).set({
    status: 'approved',
    approvedBy: actor.trim(),
    approvedAt: new Date(),
  }).where(and(eq(templates.tenantId, tenantId), eq(templates.id, templateId)))
    .returning();
  return atualizado;
}
