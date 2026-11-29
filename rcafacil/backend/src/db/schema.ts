import {
  bigint, date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

/** Toda tabela de domínio tem tenant_id. A política RLS usa essa coluna. */
export const contacts = pgTable('contacts', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  kind: text('kind').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('contacts_tenant_email_uq').on(t.tenantId, t.email),
]);

export const opportunities = pgTable('opportunities', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  contactId: uuid('contact_id').notNull().references(() => contacts.id),
  title: text('title').notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  stage: text('stage').notNull(),
  probability: integer('probability').notNull(),
  ownerId: text('owner_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('opportunities_tenant_stage_idx').on(t.tenantId, t.stage),
]);

export const stageHistory = pgTable('stage_history', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id),
  fromStage: text('from_stage'),
  toStage: text('to_stage').notNull(),
  actor: text('actor').notNull(),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('stage_history_tenant_opportunity_idx').on(t.tenantId, t.opportunityId),
]);

export const activities = pgTable('activities', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id),
  kind: text('kind').notNull(),
  description: text('description').notNull(),
  dueAt: timestamp('due_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('activities_tenant_opportunity_idx').on(t.tenantId, t.opportunityId),
]);

export const proposals = pgTable('proposals', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id),
  version: integer('version').notNull(),
  status: text('status').notNull(),
  content: text('content').notNull(),
  approvedBy: text('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  sentExecutionId: uuid('sent_execution_id'),
  sentTraceId: text('sent_trace_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('proposals_tenant_opportunity_version_uq').on(
    t.tenantId, t.opportunityId, t.version,
  ),
]);

export const goals = pgTable('goals', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  ownerId: text('owner_id').notNull(),
  periodStart: date('period_start').notNull(),
  periodEnd: date('period_end').notNull(),
  targetCents: bigint('target_cents', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const commissions = pgTable('commissions', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  proposalId: uuid('proposal_id').notNull().references(() => proposals.id),
  opportunityId: uuid('opportunity_id').notNull().references(() => opportunities.id),
  ownerId: text('owner_id').notNull(),
  rateBps: integer('rate_bps').notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  status: text('status').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('commissions_tenant_proposal_uq').on(t.tenantId, t.proposalId),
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
  contacts,
  opportunities,
  stageHistory,
  activities,
  proposals,
  goals,
  commissions,
  visualPreferences,
  emailOutbox,
};
