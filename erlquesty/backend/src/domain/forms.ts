import { and, asc, eq, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import {
  formEvents, formVersions, forms, questions,
  type DefinicaoFormulario, type TipoPergunta,
} from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovoFormulario {
  title: string;
  description?: string;
  anonymous: boolean;
  consentRequired: boolean;
  closesAt: Date;
}

export interface NovaPergunta {
  key: string;
  label: string;
  type: TipoPergunta;
  required: boolean;
  options?: string[];
  position?: number;
}

function visaFormulario(form: typeof forms.$inferSelect) {
  return {
    id: form.id,
    title: form.title,
    description: form.description,
    status: form.status,
    anonymous: form.anonymous,
    consentRequired: form.consentRequired,
    closesAt: form.closesAt,
    version: form.version,
    createdAt: form.createdAt,
    updatedAt: form.updatedAt,
  };
}

function visaPergunta(pergunta: typeof questions.$inferSelect) {
  return {
    id: pergunta.id,
    formId: pergunta.formId,
    version: pergunta.version,
    key: pergunta.key,
    label: pergunta.label,
    type: pergunta.type,
    required: pergunta.required,
    options: pergunta.options,
    position: pergunta.position,
    createdAt: pergunta.createdAt,
  };
}

export async function criarFormulario(
  tx: TenantDb,
  tenantId: string,
  input: NovoFormulario,
) {
  const [criado] = await tx.insert(forms).values({
    id: uuidv7(),
    tenantId,
    title: input.title,
    description: input.description ?? null,
    status: 'draft',
    anonymous: input.anonymous,
    consentRequired: input.consentRequired,
    closesAt: input.closesAt,
    version: 0,
  }).returning();
  if (!criado) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar o formulário.');
  }
  return visaFormulario(criado);
}

export async function listarFormularios(tx: TenantDb, tenantId: string) {
  const registros = await tx.select().from(forms)
    .where(eq(forms.tenantId, tenantId))
    .orderBy(sql`${forms.createdAt} DESC, ${forms.id} DESC`);
  return registros.map(visaFormulario);
}

export async function buscarFormulario(
  tx: TenantDb,
  tenantId: string,
  formId: string,
) {
  const [form] = await tx.select().from(forms)
    .where(and(eq(forms.tenantId, tenantId), eq(forms.id, formId)))
    .limit(1);
  if (!form) throw new AppError('NOT_FOUND', 'Formulário não encontrado.');
  return form;
}

export async function buscarFormularioView(
  tx: TenantDb,
  tenantId: string,
  formId: string,
) {
  return visaFormulario(await buscarFormulario(tx, tenantId, formId));
}

export async function adicionarPergunta(
  tx: TenantDb,
  tenantId: string,
  formId: string,
  input: NovaPergunta,
) {
  const form = await buscarFormulario(tx, tenantId, formId);
  if (form.status !== 'draft') {
    throw new AppError(
      'INVALID_REQUEST',
      'Só é possível adicionar perguntas enquanto o formulário estiver em rascunho.',
    );
  }

  const condicaoChave = and(
    eq(questions.tenantId, tenantId),
    eq(questions.formId, formId),
    eq(questions.version, form.version),
    eq(questions.key, input.key),
  );
  const [existente] = await tx.select().from(questions).where(condicaoChave).limit(1);
  if (existente) {
    throw new AppError('INVALID_REQUEST', 'Já existe uma pergunta com essa chave.');
  }

  let position = input.position;
  if (position === undefined) {
    const [{ maxima }] = await tx.select({
      maxima: sql<number>`coalesce(max(${questions.position}), 0)`,
    }).from(questions).where(and(
      eq(questions.tenantId, tenantId),
      eq(questions.formId, formId),
      eq(questions.version, form.version),
    ));
    position = (maxima ?? 0) + 1;
  }

  const [criada] = await tx.insert(questions).values({
    id: uuidv7(),
    tenantId,
    formId,
    version: form.version,
    key: input.key,
    label: input.label,
    type: input.type,
    required: input.required,
    options: input.options ?? [],
    position,
  }).onConflictDoNothing().returning();
  if (!criada) {
    throw new AppError('INVALID_REQUEST', 'Não foi possível adicionar a pergunta.');
  }
  return visaPergunta(criada);
}

export async function listarPerguntas(
  tx: TenantDb,
  tenantId: string,
  formId: string,
) {
  await buscarFormulario(tx, tenantId, formId);
  const registros = await tx.select().from(questions)
    .where(and(eq(questions.tenantId, tenantId), eq(questions.formId, formId)))
    .orderBy(asc(questions.position), asc(questions.createdAt));
  return registros.map(visaPergunta);
}

export async function publicarFormulario(
  tx: TenantDb,
  tenantId: string,
  formId: string,
  actor: string,
) {
  const form = await buscarFormulario(tx, tenantId, formId);
  if (form.status !== 'draft') {
    throw new AppError('INVALID_REQUEST', 'O formulário já foi publicado ou encerrado.');
  }

  const perguntas = await tx.select().from(questions)
    .where(and(
      eq(questions.tenantId, tenantId),
      eq(questions.formId, formId),
      eq(questions.version, form.version),
    ))
    .orderBy(asc(questions.position), asc(questions.createdAt));
  if (perguntas.length === 0) {
    throw new AppError(
      'INVALID_REQUEST',
      'Não é possível publicar um formulário sem perguntas.',
    );
  }

  const versao = form.version + 1;
  const definition: DefinicaoFormulario = {
    title: form.title,
    description: form.description,
    anonymous: form.anonymous,
    consentRequired: form.consentRequired,
    closesAt: form.closesAt.toISOString(),
    questions: perguntas.map((pergunta) => ({
      key: pergunta.key,
      label: pergunta.label,
      type: pergunta.type as TipoPergunta,
      required: pergunta.required,
      options: pergunta.options,
      position: pergunta.position,
    })),
  };

  // As perguntas do rascunho passam a pertencer à versão publicada; o
  // snapshot acima preserva exatamente a definição usada nesta publicação.
  await tx.update(questions).set({ version: versao }).where(and(
    eq(questions.tenantId, tenantId),
    eq(questions.formId, formId),
    eq(questions.version, form.version),
  ));

  const publicadoEm = new Date();
  const [atualizado] = await tx.update(forms).set({
    status: 'published',
    version: versao,
    publishedAt: publicadoEm,
    updatedAt: publicadoEm,
  }).where(and(eq(forms.tenantId, tenantId), eq(forms.id, formId))).returning();
  if (!atualizado) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível publicar o formulário.');
  }

  await tx.insert(formVersions).values({
    id: uuidv7(),
    tenantId,
    formId,
    version: versao,
    definition,
    publishedBy: actor,
  });
  await tx.insert(formEvents).values({
    id: uuidv7(),
    tenantId,
    formId,
    type: 'published',
    actor,
  });

  return {
    id: atualizado.id,
    status: 'published',
    version: atualizado.version,
    publishedAt: atualizado.publishedAt,
    createdAt: atualizado.createdAt,
    updatedAt: atualizado.updatedAt,
  };
}

export async function fecharFormulario(
  tx: TenantDb,
  tenantId: string,
  formId: string,
  actor: string,
) {
  const form = await buscarFormulario(tx, tenantId, formId);
  if (form.status !== 'published') {
    throw new AppError(
      'INVALID_REQUEST',
      'Somente um formulário publicado pode ser encerrado.',
    );
  }

  const [atualizado] = await tx.update(forms).set({
    status: 'closed',
    updatedAt: new Date(),
  }).where(and(eq(forms.tenantId, tenantId), eq(forms.id, formId))).returning();
  if (!atualizado) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível encerrar o formulário.');
  }

  await tx.insert(formEvents).values({
    id: uuidv7(),
    tenantId,
    formId,
    type: 'closed',
    actor,
  });

  return {
    id: atualizado.id,
    status: 'closed',
    version: atualizado.version,
    publishedAt: atualizado.publishedAt,
    createdAt: atualizado.createdAt,
    updatedAt: atualizado.updatedAt,
  };
}

export async function registrarEventoFormulario(
  tx: TenantDb,
  tenantId: string,
  formId: string,
  type: string,
  actor: string,
): Promise<void> {
  await tx.insert(formEvents).values({
    id: uuidv7(),
    tenantId,
    formId,
    type,
    actor,
  });
}

export async function listarEventosFormulario(
  tx: TenantDb,
  tenantId: string,
  formId: string,
) {
  await buscarFormulario(tx, tenantId, formId);
  const eventos = await tx.select().from(formEvents)
    .where(and(eq(formEvents.tenantId, tenantId), eq(formEvents.formId, formId)))
    .orderBy(asc(formEvents.createdAt), asc(formEvents.id));
  return eventos.map((evento) => ({
    type: evento.type,
    actor: evento.actor,
    createdAt: evento.createdAt,
  }));
}
