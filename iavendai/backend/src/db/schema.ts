import {
  boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

/** Toda tabela de domínio tem tenant_id. A política RLS usa essa coluna. */

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  parentId: uuid('parent_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('organizations_tenant_code_uq').on(t.tenantId, t.code),
  index('organizations_tenant_idx').on(t.tenantId),
]);

export const branches = pgTable('branches', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  organizationId: uuid('organization_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  parentId: uuid('parent_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('branches_tenant_code_uq').on(t.tenantId, t.code),
  index('branches_tenant_organization_idx').on(t.tenantId, t.organizationId),
]);

export const costCenters = pgTable('cost_centers', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  parentId: uuid('parent_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('cost_centers_tenant_code_uq').on(t.tenantId, t.code),
  index('cost_centers_tenant_idx').on(t.tenantId),
]);

export const departments = pgTable('departments', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  parentId: uuid('parent_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('departments_tenant_code_uq').on(t.tenantId, t.code),
  index('departments_tenant_idx').on(t.tenantId),
]);

/**
 * Conta do plano de contas. `code` é único por tenant; a vigência e a flag
 * `active` podem ser alteradas, mas a reclassificação fica registrada à parte.
 */
export const accounts = pgTable('accounts', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  parentId: uuid('parent_id'),
  active: boolean('active').notNull().default(true),
  validFrom: timestamp('valid_from', { withTimezone: true }).notNull().defaultNow(),
  validTo: timestamp('valid_to', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('accounts_tenant_code_uq').on(t.tenantId, t.code),
  index('accounts_tenant_idx').on(t.tenantId),
  index('accounts_tenant_parent_idx').on(t.tenantId, t.parentId),
]);

/** Histórico append-only: o código antigo e a sua vigência nunca são apagados. */
export const accountReclassifications = pgTable('account_reclassifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  oldCode: text('old_code').notNull(),
  newCode: text('new_code').notNull(),
  validFrom: timestamp('valid_from', { withTimezone: true }).notNull(),
  validTo: timestamp('valid_to', { withTimezone: true }).notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('account_reclassifications_tenant_account_idx').on(t.tenantId, t.accountId),
]);

export const journalEntries = pgTable('journal_entries', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  entryDate: timestamp('entry_date', { withTimezone: true }).notNull(),
  description: text('description').notNull(),
  status: text('status').notNull().default('posted'),
  periodId: uuid('period_id'),
  totalDebitCents: integer('total_debit_cents').notNull(),
  totalCreditCents: integer('total_credit_cents').notNull(),
  reversesEntryId: uuid('reverses_entry_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('journal_entries_tenant_idx').on(t.tenantId),
  index('journal_entries_tenant_period_idx').on(t.tenantId, t.periodId),
]);

export const journalLines = pgTable('journal_lines', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  journalEntryId: uuid('journal_entry_id').notNull().references(() => journalEntries.id),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  debitCents: integer('debit_cents').notNull(),
  creditCents: integer('credit_cents').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('journal_lines_tenant_entry_idx').on(t.tenantId, t.journalEntryId),
  index('journal_lines_tenant_account_idx').on(t.tenantId, t.accountId),
]);

export const inventoryItems = pgTable('inventory_items', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  sku: text('sku').notNull(),
  description: text('description').notNull(),
  unitCostCents: integer('unit_cost_cents').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('inventory_items_tenant_sku_uq').on(t.tenantId, t.sku),
  index('inventory_items_tenant_idx').on(t.tenantId),
]);

export const inventoryLocations = pgTable('inventory_locations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  description: text('description').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('inventory_locations_tenant_code_uq').on(t.tenantId, t.code),
  index('inventory_locations_tenant_idx').on(t.tenantId),
]);

export const inventoryBalances = pgTable('inventory_balances', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  itemId: uuid('item_id').notNull().references(() => inventoryItems.id),
  locationId: uuid('location_id').notNull().references(() => inventoryLocations.id),
  quantityOnHand: integer('quantity_on_hand').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('inventory_balances_tenant_item_location_uq').on(t.tenantId, t.itemId, t.locationId),
  index('inventory_balances_tenant_item_idx').on(t.tenantId, t.itemId),
]);

export const inventoryMovements = pgTable('inventory_movements', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  itemId: uuid('item_id').notNull().references(() => inventoryItems.id),
  locationId: uuid('location_id').notNull().references(() => inventoryLocations.id),
  destinationLocationId: uuid('destination_location_id'),
  kind: text('kind').notNull(),
  quantity: integer('quantity').notNull(),
  balanceAfter: integer('balance_after').notNull(),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('inventory_movements_tenant_item_idx').on(t.tenantId, t.itemId),
  index('inventory_movements_tenant_location_idx').on(t.tenantId, t.locationId),
]);

export const statementLines = pgTable('statement_lines', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  statementDate: timestamp('statement_date', { withTimezone: true }).notNull(),
  description: text('description').notNull(),
  amountCents: integer('amount_cents').notNull(),
  externalReference: text('external_reference').notNull(),
  reconciled: boolean('reconciled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('statement_lines_tenant_idx').on(t.tenantId),
]);

export const reconciliations = pgTable('reconciliations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  statementLineId: uuid('statement_line_id').notNull().references(() => statementLines.id),
  journalLineId: uuid('journal_line_id').notNull().references(() => journalLines.id),
  status: text('status').notNull().default('matched'),
  differenceCents: integer('difference_cents').notNull(),
  reviewedBy: text('reviewed_by'),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('reconciliations_tenant_statement_idx').on(t.tenantId, t.statementLineId),
]);

export const periods = pgTable('periods', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('periods_tenant_code_uq').on(t.tenantId, t.code),
  index('periods_tenant_idx').on(t.tenantId),
]);

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  periodId: uuid('period_id').notNull().references(() => periods.id),
  recipient: text('recipient').notNull(),
  executionId: uuid('execution_id').notNull(),
  traceId: text('trace_id').notNull(),
  connectorVersion: text('connector_version'),
  idempotencyKey: text('idempotency_key').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('notifications_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('notifications_tenant_period_idx').on(t.tenantId, t.periodId),
]);

export const iavendaiEvents = pgTable('iavendai_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id').notNull(),
  type: text('type').notNull(),
  actor: text('actor'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('iavendai_events_tenant_entity_idx').on(t.tenantId, t.entityType, t.entityId),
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
  organizations,
  branches,
  costCenters,
  departments,
  accounts,
  accountReclassifications,
  journalEntries,
  journalLines,
  inventoryItems,
  inventoryLocations,
  inventoryBalances,
  inventoryMovements,
  statementLines,
  reconciliations,
  periods,
  notifications,
  iavendaiEvents,
  visualPreferences,
  emailOutbox,
};
