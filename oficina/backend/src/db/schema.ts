import {
  index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

export interface ItemChecklist {
  item: string;
  ok: boolean;
  observacao?: string;
}

export interface MetadadoContabil {
  destino: string;
  via: string;
  tipo: string;
  descricao: string;
  totalCents: number;
  plate: string;
  budgetId: string;
  closedAt: string;
}

/** Toda tabela de domínio tem tenant_id. A política RLS usa essa coluna. */
export const vehicles = pgTable('vehicles', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  customerName: text('customer_name').notNull(),
  customerEmail: text('customer_email').notNull(),
  make: text('make').notNull(),
  model: text('model').notNull(),
  modelYear: integer('model_year'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('vehicles_tenant_idx').on(t.tenantId),
]);

/**
 * Uma placa nunca é reaproveitada dentro do tenant — nem depois de encerrada.
 * A restrição cobre todas as linhas, inclusive as vigências já fechadas.
 */
export const plateHistory = pgTable('plate_history', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  vehicleId: uuid('vehicle_id').notNull().references(() => vehicles.id),
  plate: text('plate').notNull(),
  originPlate: text('origin_plate'),
  conversionRule: text('conversion_rule'),
  convertedAt: timestamp('converted_at', { withTimezone: true }),
  actor: text('actor'),
  validFrom: timestamp('valid_from', { withTimezone: true }).notNull(),
  validTo: timestamp('valid_to', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('plate_history_tenant_plate_uq').on(t.tenantId, t.plate),
  index('plate_history_tenant_vehicle_idx').on(t.tenantId, t.vehicleId),
]);

export const parts = pgTable('parts', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  sku: text('sku').notNull(),
  description: text('description').notNull(),
  unitCostCents: integer('unit_cost_cents').notNull(),
  quantityOnHand: integer('quantity_on_hand').notNull(),
  minQuantity: integer('min_quantity'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('parts_tenant_sku_uq').on(t.tenantId, t.sku),
  index('parts_tenant_idx').on(t.tenantId),
]);

export const bays = pgTable('bays', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('bays_tenant_code_uq').on(t.tenantId, t.code),
  index('bays_tenant_idx').on(t.tenantId),
]);

export const serviceOrders = pgTable('service_orders', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  vehicleId: uuid('vehicle_id').notNull().references(() => vehicles.id),
  plateHistoryId: uuid('plate_history_id'),
  plate: text('plate').notNull(),
  diagnostic: text('diagnostic').notNull(),
  entryAt: timestamp('entry_at', { withTimezone: true }).notNull(),
  customerEmail: text('customer_email'),
  status: text('status').notNull().default('draft'),
  accountingMetadata: jsonb('accounting_metadata').$type<MetadadoContabil>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
}, (t) => [
  index('service_orders_tenant_idx').on(t.tenantId),
  index('service_orders_tenant_vehicle_idx').on(t.tenantId, t.vehicleId),
]);

export const budgets = pgTable('budgets', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  serviceOrderId: uuid('service_order_id').notNull().references(() => serviceOrders.id),
  totalCents: integer('total_cents').notNull(),
  status: text('status').notNull().default('draft'),
  approvalRecord: text('approval_record'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('budgets_tenant_service_order_uq').on(t.tenantId, t.serviceOrderId),
  index('budgets_tenant_idx').on(t.tenantId),
]);

export const budgetApprovals = pgTable('budget_approvals', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  budgetId: uuid('budget_id').notNull().references(() => budgets.id),
  actor: text('actor').notNull(),
  approvalRecord: text('approval_record').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('budget_approvals_tenant_budget_idx').on(t.tenantId, t.budgetId),
]);

export const serviceOrderItems = pgTable('service_order_items', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  serviceOrderId: uuid('service_order_id').notNull().references(() => serviceOrders.id),
  kind: text('kind').notNull(),
  partId: uuid('part_id'),
  description: text('description').notNull(),
  quantity: integer('quantity').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(),
  totalCents: integer('total_cents').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('service_order_items_tenant_order_idx').on(t.tenantId, t.serviceOrderId),
]);

export const appointments = pgTable('appointments', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  serviceOrderId: uuid('service_order_id').notNull().references(() => serviceOrders.id),
  bayId: uuid('bay_id').notNull().references(() => bays.id),
  team: text('team').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('appointments_tenant_bay_interval_idx').on(t.tenantId, t.bayId, t.startsAt, t.endsAt),
  index('appointments_tenant_order_idx').on(t.tenantId, t.serviceOrderId),
]);

export const inspections = pgTable('inspections', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  serviceOrderId: uuid('service_order_id').notNull().references(() => serviceOrders.id),
  phase: text('phase').notNull(),
  checklist: jsonb('checklist').$type<ItemChecklist[]>().notNull(),
  photoKeys: jsonb('photo_keys').$type<string[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('inspections_tenant_order_idx').on(t.tenantId, t.serviceOrderId),
]);

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  serviceOrderId: uuid('service_order_id').notNull().references(() => serviceOrders.id),
  email: text('email').notNull(),
  executionId: uuid('execution_id').notNull(),
  traceId: text('trace_id').notNull(),
  connectorVersion: text('connector_version'),
  idempotencyKey: text('idempotency_key').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('notifications_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('notifications_tenant_order_idx').on(t.tenantId, t.serviceOrderId),
]);

export const serviceOrderEvents = pgTable('service_order_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  serviceOrderId: uuid('service_order_id').notNull().references(() => serviceOrders.id),
  type: text('type').notNull(),
  actor: text('actor'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('service_order_events_tenant_order_idx').on(t.tenantId, t.serviceOrderId),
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
  vehicles,
  plateHistory,
  parts,
  bays,
  serviceOrders,
  budgets,
  budgetApprovals,
  serviceOrderItems,
  appointments,
  inspections,
  notifications,
  serviceOrderEvents,
  visualPreferences,
  emailOutbox,
};
