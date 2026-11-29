import {
  boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

export type TipoPergunta = 'text' | 'single_choice' | 'multiple_choice' | 'scale';

export interface RespostaAnswer {
  key: string;
  value: string | number | string[];
}

export interface DefinicaoPergunta {
  key: string;
  label: string;
  type: TipoPergunta;
  required: boolean;
  options: string[];
  position: number;
}

export interface DefinicaoFormulario {
  title: string;
  description: string | null;
  anonymous: boolean;
  consentRequired: boolean;
  closesAt: string;
  questions: DefinicaoPergunta[];
}

/** Toda tabela de domínio tem tenant_id. A política RLS usa essa coluna. */
export const forms = pgTable('forms', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  status: text('status').notNull(),
  anonymous: boolean('anonymous').notNull(),
  consentRequired: boolean('consent_required').notNull(),
  closesAt: timestamp('closes_at', { withTimezone: true }).notNull(),
  version: integer('version').notNull().default(0),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('forms_tenant_idx').on(t.tenantId),
]);

export const formVersions = pgTable('form_versions', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  formId: uuid('form_id').notNull().references(() => forms.id),
  version: integer('version').notNull(),
  definition: jsonb('definition').$type<DefinicaoFormulario>().notNull(),
  publishedBy: text('published_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('form_versions_tenant_form_version_uq')
    .on(t.tenantId, t.formId, t.version),
]);

export const questions = pgTable('questions', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  formId: uuid('form_id').notNull().references(() => forms.id),
  version: integer('version').notNull(),
  key: text('key').notNull(),
  label: text('label').notNull(),
  type: text('type').notNull(),
  required: boolean('required').notNull(),
  options: jsonb('options').$type<string[]>().notNull().default([]),
  position: integer('position').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('questions_tenant_form_version_key_uq')
    .on(t.tenantId, t.formId, t.version, t.key),
  index('questions_tenant_form_idx').on(t.tenantId, t.formId),
]);

export const invitations = pgTable('invitations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  formId: uuid('form_id').notNull().references(() => forms.id),
  email: text('email').notNull(),
  participantKey: text('participant_key').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  executionId: uuid('execution_id').notNull(),
  traceId: text('trace_id').notNull(),
  connectorVersion: text('connector_version'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('invitations_tenant_idempotency_key_uq')
    .on(t.tenantId, t.idempotencyKey),
  index('invitations_tenant_form_idx').on(t.tenantId, t.formId),
]);

export const responses = pgTable('responses', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  formId: uuid('form_id').notNull().references(() => forms.id),
  participantKey: text('participant_key').notNull(),
  anonymous: boolean('anonymous').notNull(),
  consent: boolean('consent').notNull(),
  answers: jsonb('answers').$type<RespostaAnswer[]>().notNull(),
  origin: text('origin'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('responses_tenant_form_participant_uq')
    .on(t.tenantId, t.formId, t.participantKey),
  index('responses_tenant_form_idx').on(t.tenantId, t.formId),
]);

export const formEvents = pgTable('form_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  formId: uuid('form_id').notNull().references(() => forms.id),
  type: text('type').notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('form_events_tenant_form_idx').on(t.tenantId, t.formId),
]);

export const responseEvents = pgTable('response_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  // Referência lógica: o evento é append-only e sobrevive à exclusão da resposta.
  responseId: uuid('response_id').notNull(),
  type: text('type').notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('response_events_tenant_response_idx').on(t.tenantId, t.responseId),
]);

/**
 * Preferência visual do COLOR STUDIO. O tenant vem do token; subject_id é a
 * chave do escopo: tenant para aplicativo/empresa e usuário para usuario.
 */
export const visualPreferences = pgTable('visual_preferences', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  escopo: text('escopo').notNull(),
  appId: text('app_id').notNull(),
  subjectId: uuid('subject_id').notNull(),
  chave: text('chave').notNull(),
  valor: text('valor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('visual_preferences_tenant_scope_subject_key_uq')
    .on(t.tenantId, t.escopo, t.subjectId, t.chave),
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
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('email_outbox_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('email_outbox_tenant_status_idx').on(t.tenantId, t.status),
]);

export const schema = {
  forms,
  formVersions,
  questions,
  invitations,
  responses,
  formEvents,
  responseEvents,
  visualPreferences,
  emailOutbox,
};
