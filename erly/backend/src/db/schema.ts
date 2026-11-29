import {
  index, integer, jsonb, pgTable, smallint, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

/** Toda tabela de tenant declara tenant_id; a política RLS usa essa coluna. */
const tempo = { withTimezone: true } as const;

export const conversas = pgTable('erly_conversations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  subjectId: uuid('subject_id').notNull(),
  titulo: text('title').notNull(),
  status: text('status').notNull().default('aberta'),
  retentionDays: integer('retention_days').notNull().default(30),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('erly_conversations_tenant_subject_idx').on(t.tenantId, t.subjectId),
]);

export const templates = pgTable('erly_prompt_templates', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  version: integer('version').notNull(),
  body: text('body').notNull(),
  variables: jsonb('variables').$type<string[]>().notNull(),
  status: text('status').notNull().default('rascunho'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('erly_templates_tenant_code_version_uq').on(t.tenantId, t.code, t.version),
]);

export const documentos = pgTable('erly_context_documents', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  titulo: text('title').notNull(),
  trecho: text('excerpt').notNull(),
  origem: text('origin').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('erly_context_documents_tenant_idx').on(t.tenantId),
]);

export const selecoes = pgTable('erly_context_selections', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  conversationId: uuid('conversation_id').notNull()
    .references(() => conversas.id, { onDelete: 'cascade' }),
  documentId: uuid('document_id').notNull()
    .references(() => documentos.id, { onDelete: 'cascade' }),
  origem: text('origin').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('erly_context_selections_tenant_conversation_idx').on(t.tenantId, t.conversationId),
]);

export const mensagens = pgTable('erly_messages', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  conversationId: uuid('conversation_id').notNull()
    .references(() => conversas.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  content: text('content').notNull(),
  origem: text('origin').notNull().default('consulta_oficial'),
  templateId: uuid('template_id'),
  templateVersion: integer('template_version'),
  moderacao: text('moderation').notNull().default('aprovado'),
  executionId: text('execution_id'),
  traceId: text('trace_id'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('erly_messages_tenant_conversation_idx').on(t.tenantId, t.conversationId),
]);

export const avaliacoes = pgTable('erly_evaluations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  messageId: uuid('message_id').notNull()
    .references(() => mensagens.id, { onDelete: 'cascade' }),
  nota: smallint('score').notNull(),
  correcao: text('correction').notNull().default(''),
  motivo: text('reason').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('erly_evaluations_tenant_message_uq').on(t.tenantId, t.messageId),
]);

export const preferencias = pgTable('erly_preferences', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  subjectId: uuid('subject_id').notNull(),
  chave: text('key').notNull(),
  valor: text('value').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('erly_preferences_tenant_subject_key_uq').on(t.tenantId, t.subjectId, t.chave),
]);

export const eventosPrivacidade = pgTable('erly_privacy_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  subjectId: uuid('subject_id').notNull(),
  tipo: text('kind').notNull(),
  detalhes: jsonb('details').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
});

export const notificacoes = pgTable('erly_notifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  conversationId: uuid('conversation_id').notNull()
    .references(() => conversas.id, { onDelete: 'cascade' }),
  recipient: text('recipient').notNull(),
  subject: text('subject').notNull(),
  executionId: text('execution_id').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  traceId: text('trace_id').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('erly_notifications_tenant_idempotency_uq').on(t.tenantId, t.idempotencyKey),
]);

/** P4: registro local do efeito externo `email.send`, com RLS por tenant. */
export const emailOutbox = pgTable('email_outbox', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  aggregateType: text('aggregate_type').notNull(),
  aggregateId: text('aggregate_id').notNull(),
  evento: text('evento').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  status: text('status').notNull(),
  executionId: uuid('execution_id'),
  traceId: text('trace_id'),
  connectorVersion: text('connector_version'),
  erro: text('erro'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('email_outbox_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('email_outbox_tenant_status_idx').on(t.tenantId, t.status),
]);

export const schema = {
  conversas,
  templates,
  documentos,
  selecoes,
  mensagens,
  avaliacoes,
  preferencias,
  eventosPrivacidade,
  notificacoes,
  emailOutbox,
};
