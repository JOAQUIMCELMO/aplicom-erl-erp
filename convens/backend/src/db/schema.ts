import { sql } from 'drizzle-orm';
import {
  bigint, boolean, index, integer, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

/** Toda tabela de domínio tem tenant_id. A política RLS usa essa coluna. */
export const contacts = pgTable('contacts', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  tipo: text('tipo').notNull(),
  origem: text('origem').notNull(),
  oportunidadeRef: text('oportunidade_ref'),
  consentimento: boolean('consentimento').notNull(),
  anonimizado: boolean('anonimizado').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('contacts_tenant_email_uq').on(t.tenantId, sql`lower(${t.email})`),
]);

export const contactEvents = pgTable('contact_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  contactId: uuid('contact_id').notNull().references(() => contacts.id),
  type: text('type').notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('contact_events_tenant_contact_idx').on(t.tenantId, t.contactId),
]);

export const conversations = pgTable('conversations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  contactId: uuid('contact_id').notNull().references(() => contacts.id),
  channel: text('channel').notNull(),
  assunto: text('assunto').notNull(),
  status: text('status').notNull(),
  operator: text('operator'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('conversations_tenant_contact_idx').on(t.tenantId, t.contactId),
]);

export const conversationEvents = pgTable('conversation_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  conversationId: uuid('conversation_id').notNull().references(() => conversations.id),
  type: text('type').notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('conversation_events_tenant_conversation_idx').on(t.tenantId, t.conversationId),
]);

export const conversationTags = pgTable('conversation_tags', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  conversationId: uuid('conversation_id').notNull().references(() => conversations.id),
  tag: text('tag').notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('conversation_tags_tenant_conversation_tag_uq')
    .on(t.tenantId, t.conversationId, t.tag),
]);

export const messages = pgTable('messages', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  conversationId: uuid('conversation_id').notNull().references(() => conversations.id),
  direction: text('direction').notNull(),
  body: text('body').notNull(),
  status: text('status').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('messages_tenant_conversation_idx').on(t.tenantId, t.conversationId),
]);

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  conversationId: uuid('conversation_id').notNull().references(() => conversations.id),
  idempotencyKey: text('idempotency_key').notNull(),
  executionId: uuid('execution_id').notNull(),
  traceId: text('trace_id').notNull(),
  connectorVersion: text('connector_version'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('notifications_tenant_idempotency_key_uq')
    .on(t.tenantId, t.idempotencyKey),
  index('notifications_tenant_conversation_idx').on(t.tenantId, t.conversationId),
]);

export const catalogItems = pgTable('catalog_items', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  sku: text('sku').notNull(),
  name: text('name').notNull(),
  amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
  currency: text('currency').notNull(),
  available: boolean('available').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('catalog_items_tenant_sku_uq').on(t.tenantId, t.sku),
]);

export const orders = pgTable('orders', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  conversationId: uuid('conversation_id').notNull().references(() => conversations.id),
  idempotencyKey: text('idempotency_key').notNull(),
  totalCents: bigint('total_cents', { mode: 'number' }).notNull(),
  currency: text('currency').notNull(),
  status: text('status').notNull(),
  actor: text('actor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('orders_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
]);

export const orderItems = pgTable('order_items', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  orderId: uuid('order_id').notNull().references(() => orders.id),
  sku: text('sku').notNull(),
  name: text('name').notNull(),
  quantity: integer('quantity').notNull(),
  unitAmountCents: bigint('unit_amount_cents', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('order_items_tenant_order_idx').on(t.tenantId, t.orderId),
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
  contactEvents,
  conversations,
  conversationEvents,
  conversationTags,
  messages,
  notifications,
  catalogItems,
  orders,
  orderItems,
  visualPreferences,
  emailOutbox,
};
