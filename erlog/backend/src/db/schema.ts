import {
  boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

/** Toda tabela de domínio tem tenant_id; a política RLS usa essa coluna. */
const tempo = { withTimezone: true } as const;

export const zones = pgTable('zones', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  cepPrefix: text('cep_prefix').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('zones_tenant_code_uq').on(t.tenantId, t.code),
  index('zones_tenant_prefix_idx').on(t.tenantId, t.cepPrefix),
]);

export const deliveryOptions = pgTable('delivery_options', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  description: text('description').notNull(),
  amountCents: integer('amount_cents').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('delivery_options_tenant_code_uq').on(t.tenantId, t.code),
  index('delivery_options_tenant_idx').on(t.tenantId),
]);

export const vehicles = pgTable('vehicles', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  plate: text('plate').notNull(),
  originalPlate: text('original_plate').notNull(),
  plateRule: text('plate_rule'),
  model: text('model'),
  capacityKg: integer('capacity_kg').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('vehicles_tenant_code_uq').on(t.tenantId, t.code),
  uniqueIndex('vehicles_tenant_plate_uq').on(t.tenantId, t.plate),
  index('vehicles_tenant_active_idx').on(t.tenantId, t.active),
]);

export const drivers = pgTable('drivers', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('drivers_tenant_code_uq').on(t.tenantId, t.code),
  index('drivers_tenant_active_idx').on(t.tenantId, t.active),
]);

export const routes = pgTable('routes', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  vehicleId: uuid('vehicle_id').notNull().references(() => vehicles.id),
  driverId: uuid('driver_id').notNull().references(() => drivers.id),
  startsAt: timestamp('starts_at', tempo).notNull(),
  endsAt: timestamp('ends_at', tempo).notNull(),
  status: text('status').notNull().default('planned'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('routes_tenant_code_uq').on(t.tenantId, t.code),
  index('routes_tenant_vehicle_window_idx').on(t.tenantId, t.vehicleId, t.startsAt, t.endsAt),
  index('routes_tenant_driver_window_idx').on(t.tenantId, t.driverId, t.startsAt, t.endsAt),
  index('routes_tenant_status_idx').on(t.tenantId, t.status),
]);

export const deliveries = pgTable('deliveries', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  deliveryNumber: text('delivery_number').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  reference: text('reference'),
  zoneId: uuid('zone_id').notNull().references(() => zones.id),
  deliveryOptionId: uuid('delivery_option_id').notNull().references(() => deliveryOptions.id),
  recipientName: text('recipient_name').notNull(),
  address: text('address').notNull(),
  cep: text('cep').notNull(),
  scheduledFrom: timestamp('scheduled_from', tempo).notNull(),
  scheduledTo: timestamp('scheduled_to', tempo).notNull(),
  status: text('status').notNull().default('pending'),
  routeId: uuid('route_id'),
  position: integer('position'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('deliveries_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  uniqueIndex('deliveries_tenant_number_uq').on(t.tenantId, t.deliveryNumber),
  uniqueIndex('deliveries_tenant_route_position_uq').on(t.tenantId, t.routeId, t.position),
  index('deliveries_tenant_status_idx').on(t.tenantId, t.status),
  index('deliveries_tenant_created_idx').on(t.tenantId, t.createdAt),
]);

export const checkpoints = pgTable('checkpoints', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  deliveryId: uuid('delivery_id').notNull().references(() => deliveries.id),
  status: text('status').notNull(),
  note: text('note'),
  actor: text('actor'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('checkpoints_tenant_delivery_idx').on(t.tenantId, t.deliveryId),
]);

export const proofs = pgTable('proofs', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  deliveryId: uuid('delivery_id').notNull().references(() => deliveries.id),
  recipientName: text('recipient_name').notNull(),
  note: text('note'),
  reference: text('reference').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('proofs_tenant_delivery_uq').on(t.tenantId, t.deliveryId),
]);

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  deliveryId: uuid('delivery_id').notNull().references(() => deliveries.id),
  recipient: text('recipient').notNull(),
  executionId: uuid('execution_id').notNull(),
  traceId: text('trace_id').notNull(),
  connectorVersion: text('connector_version'),
  idempotencyKey: text('idempotency_key').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('notifications_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('notifications_tenant_delivery_idx').on(t.tenantId, t.deliveryId),
]);

export const entregasEvents = pgTable('entregas_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id').notNull(),
  type: text('type').notNull(),
  actor: text('actor'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('entregas_events_tenant_entity_idx').on(t.tenantId, t.entityType, t.entityId),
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
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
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
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('email_outbox_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('email_outbox_tenant_status_idx').on(t.tenantId, t.status),
]);

export const schema = {
  zones, deliveryOptions, vehicles, drivers, routes, deliveries, checkpoints,
  proofs, notifications, entregasEvents, visualPreferences, emailOutbox,
};
