import {
  bigint, index, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

/** Toda tabela de domínio tem tenant_id. A política RLS usa essa coluna. */
export const charges = pgTable('charges', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  orderReference: text('order_reference').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  currency: text('currency').notNull(),
  dueDate: timestamp('due_date', { withTimezone: true }).notNull(),
  customerEmail: text('customer_email').notNull(),
  status: text('status').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('charges_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('charges_tenant_status_idx').on(t.tenantId, t.status),
]);

export const subscriptions = pgTable('subscriptions', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  name: text('name').notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  currency: text('currency').notNull(),
  cycle: text('cycle').notNull(),
  status: text('status').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('subscriptions_tenant_status_idx').on(t.tenantId, t.status),
]);

export const subscriptionEvents = pgTable('subscription_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  subscriptionId: uuid('subscription_id').notNull().references(() => subscriptions.id),
  type: text('type').notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('subscription_events_tenant_subscription_idx').on(t.tenantId, t.subscriptionId),
]);

export const refunds = pgTable('refunds', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  chargeId: uuid('charge_id').notNull().references(() => charges.id),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  actor: text('actor').notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('refunds_tenant_charge_idx').on(t.tenantId, t.chargeId),
]);

export const statements = pgTable('statements', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  chargeId: uuid('charge_id').notNull().references(() => charges.id),
  externalId: text('external_id').notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  currency: text('currency').notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('statements_tenant_external_id_uq').on(t.tenantId, t.externalId),
  index('statements_tenant_charge_idx').on(t.tenantId, t.chargeId),
]);

export const reconciliationReviews = pgTable('reconciliation_reviews', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  statementId: uuid('statement_id').notNull().references(() => statements.id),
  chargeId: uuid('charge_id').notNull().references(() => charges.id),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('reconciliation_reviews_tenant_statement_idx').on(t.tenantId, t.statementId),
]);

export const disputes = pgTable('disputes', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  chargeId: uuid('charge_id').notNull().references(() => charges.id),
  reason: text('reason').notNull(),
  evidence: text('evidence').notNull(),
  responsible: text('responsible').notNull(),
  deadline: timestamp('deadline', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('disputes_tenant_charge_idx').on(t.tenantId, t.chargeId),
]);

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  chargeId: uuid('charge_id').notNull().references(() => charges.id),
  idempotencyKey: text('idempotency_key').notNull(),
  executionId: uuid('execution_id').notNull(),
  traceId: text('trace_id').notNull(),
  connectorVersion: text('connector_version'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('notifications_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('notifications_tenant_charge_idx').on(t.tenantId, t.chargeId),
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
  charges,
  subscriptions,
  subscriptionEvents,
  refunds,
  statements,
  reconciliationReviews,
  disputes,
  notifications,
  visualPreferences,
  emailOutbox,
};
