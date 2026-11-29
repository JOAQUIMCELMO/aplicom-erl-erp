import {
  index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

export interface LinhaContabil {
  expenseId: string;
  description: string;
  amountCents: number;
  category: string;
  costCenter: string;
}

/** Toda tabela de domínio tem tenant_id. A política RLS usa essa coluna. */
export const policies = pgTable('policies', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  category: text('category').notNull(),
  costCenter: text('cost_center'),
  maxAutoApproveCents: integer('max_auto_approve_cents').notNull(),
  firstApprover: text('first_approver').notNull(),
  secondApprover: text('second_approver').notNull(),
  secondThresholdCents: integer('second_threshold_cents').notNull(),
  recipientEmail: text('recipient_email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('policies_tenant_category_cost_center_uq')
    .on(t.tenantId, t.category, t.costCenter),
  index('policies_tenant_idx').on(t.tenantId),
]);

export const expenses = pgTable('expenses', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  description: text('description').notNull(),
  amountCents: integer('amount_cents').notNull(),
  currency: text('currency').notNull(),
  category: text('category').notNull(),
  costCenter: text('cost_center').notNull(),
  spentAt: timestamp('spent_at', { withTimezone: true }).notNull(),
  receiptKey: text('receipt_key').notNull(),
  advanceId: uuid('advance_id'),
  status: text('status').notNull(),
  requiredApprover: text('required_approver'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('expenses_tenant_receipt_key_uq').on(t.tenantId, t.receiptKey),
  index('expenses_tenant_idx').on(t.tenantId),
]);

export const approvals = pgTable('approvals', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  expenseId: uuid('expense_id').notNull().references(() => expenses.id),
  actor: text('actor').notNull(),
  decision: text('decision').notNull(),
  parecer: text('parecer'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('approvals_tenant_expense_idx').on(t.tenantId, t.expenseId),
]);

export const advances = pgTable('advances', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  collaboratorKey: text('collaborator_key').notNull(),
  amountCents: integer('amount_cents').notNull(),
  balanceCents: integer('balance_cents').notNull(),
  currency: text('currency').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('advances_tenant_idx').on(t.tenantId),
]);

export const closings = pgTable('closings', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  period: text('period').notNull(),
  closesAt: timestamp('closes_at', { withTimezone: true }).notNull(),
  status: text('status').notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('closings_tenant_period_uq').on(t.tenantId, t.period),
]);

export const closingExceptions = pgTable('closing_exceptions', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  closingId: uuid('closing_id').notNull().references(() => closings.id),
  justification: text('justification').notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('closing_exceptions_tenant_closing_idx').on(t.tenantId, t.closingId),
]);

export const accountingBatches = pgTable('accounting_batches', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  period: text('period').notNull(),
  totalCents: integer('total_cents').notNull(),
  count: integer('count').notNull(),
  lines: jsonb('lines').$type<LinhaContabil[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('accounting_batches_tenant_period_idx').on(t.tenantId, t.period),
]);

export const expenseEvents = pgTable('expense_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  expenseId: uuid('expense_id').notNull().references(() => expenses.id),
  type: text('type').notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('expense_events_tenant_expense_idx').on(t.tenantId, t.expenseId),
]);

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  expenseId: uuid('expense_id').notNull().references(() => expenses.id),
  email: text('email').notNull(),
  executionId: uuid('execution_id').notNull(),
  traceId: text('trace_id').notNull(),
  connectorVersion: text('connector_version'),
  idempotencyKey: text('idempotency_key').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('notifications_tenant_idempotency_key_uq')
    .on(t.tenantId, t.idempotencyKey),
  index('notifications_tenant_expense_idx').on(t.tenantId, t.expenseId),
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
  policies,
  expenses,
  approvals,
  advances,
  closings,
  closingExceptions,
  accountingBatches,
  expenseEvents,
  notifications,
  visualPreferences,
  emailOutbox,
};
