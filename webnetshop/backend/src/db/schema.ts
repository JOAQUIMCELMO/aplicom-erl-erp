import {
  boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

/** Toda tabela de domínio tem tenant_id; a política RLS usa essa coluna. */
const tempo = { withTimezone: true } as const;

export const categories = pgTable('categories', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  parentId: uuid('parent_id'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('categories_tenant_code_uq').on(t.tenantId, t.code),
  index('categories_tenant_parent_idx').on(t.tenantId, t.parentId),
]);

export const products = pgTable('products', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  categoryId: uuid('category_id'),
  description: text('description'),
  status: text('status').notNull().default('draft'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('products_tenant_code_uq').on(t.tenantId, t.code),
  index('products_tenant_status_idx').on(t.tenantId, t.status),
]);

export const variants = pgTable('variants', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  productId: uuid('product_id').notNull().references(() => products.id),
  sku: text('sku').notNull(),
  description: text('description'),
  stockOnHand: integer('stock_on_hand').notNull().default(0),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('variants_tenant_sku_uq').on(t.tenantId, t.sku),
  index('variants_tenant_product_idx').on(t.tenantId, t.productId),
]);

export const prices = pgTable('prices', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  variantId: uuid('variant_id').notNull().references(() => variants.id),
  amountCents: integer('amount_cents').notNull(),
  validFrom: timestamp('valid_from', tempo).notNull().defaultNow(),
  validTo: timestamp('valid_to', tempo),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('prices_tenant_variant_idx').on(t.tenantId, t.variantId),
]);

export const shippingOptions = pgTable('shipping_options', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  description: text('description').notNull(),
  amountCents: integer('amount_cents').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('shipping_options_tenant_code_uq').on(t.tenantId, t.code),
  index('shipping_options_tenant_idx').on(t.tenantId),
]);

export const carts = pgTable('carts', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  sessionId: text('session_id').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('carts_tenant_session_uq').on(t.tenantId, t.sessionId),
  index('carts_tenant_idx').on(t.tenantId),
]);

export const cartItems = pgTable('cart_items', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  cartId: uuid('cart_id').notNull().references(() => carts.id),
  variantId: uuid('variant_id').notNull().references(() => variants.id),
  quantity: integer('quantity').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('cart_items_tenant_cart_variant_uq').on(t.tenantId, t.cartId, t.variantId),
  index('cart_items_tenant_cart_idx').on(t.tenantId, t.cartId),
]);

export const orders = pgTable('orders', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  orderNumber: text('order_number').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  customerSessionId: text('customer_session_id').notNull(),
  status: text('status').notNull().default('pending_payment'),
  subtotalCents: integer('subtotal_cents').notNull(),
  shippingCents: integer('shipping_cents').notNull(),
  totalCents: integer('total_cents').notNull(),
  channel: text('channel').notNull().default('loja'),
  shippingOptionId: uuid('shipping_option_id'),
  cancelledAt: timestamp('cancelled_at', tempo),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('orders_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  uniqueIndex('orders_tenant_number_uq').on(t.tenantId, t.orderNumber),
  index('orders_tenant_created_idx').on(t.tenantId, t.createdAt),
]);

export const orderItems = pgTable('order_items', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  orderId: uuid('order_id').notNull().references(() => orders.id),
  variantId: uuid('variant_id').notNull().references(() => variants.id),
  sku: text('sku').notNull(),
  description: text('description'),
  quantity: integer('quantity').notNull(),
  unitPriceCents: integer('unit_price_cents').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('order_items_tenant_order_idx').on(t.tenantId, t.orderId),
  index('order_items_tenant_variant_idx').on(t.tenantId, t.variantId),
]);

export const returns = pgTable('returns', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  orderId: uuid('order_id').notNull().references(() => orders.id),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('requested'),
  approvedBy: text('approved_by'),
  approvedAt: timestamp('approved_at', tempo),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('returns_tenant_order_idx').on(t.tenantId, t.orderId),
]);

export const returnItems = pgTable('return_items', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  returnId: uuid('return_id').notNull().references(() => returns.id),
  variantId: uuid('variant_id').notNull().references(() => variants.id),
  quantity: integer('quantity').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('return_items_tenant_return_idx').on(t.tenantId, t.returnId),
]);

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  orderId: uuid('order_id').notNull().references(() => orders.id),
  recipient: text('recipient').notNull(),
  executionId: uuid('execution_id').notNull(),
  traceId: text('trace_id').notNull(),
  connectorVersion: text('connector_version'),
  idempotencyKey: text('idempotency_key').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('notifications_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('notifications_tenant_order_idx').on(t.tenantId, t.orderId),
]);

export const stockMovements = pgTable('stock_movements', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  variantId: uuid('variant_id').notNull().references(() => variants.id),
  kind: text('kind').notNull(),
  quantity: integer('quantity').notNull(),
  balanceAfter: integer('balance_after').notNull(),
  orderId: uuid('order_id'),
  returnId: uuid('return_id'),
  note: text('note'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('stock_movements_tenant_variant_idx').on(t.tenantId, t.variantId),
  index('stock_movements_tenant_order_idx').on(t.tenantId, t.orderId),
]);

export const webnetshopEvents = pgTable('webnetshop_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id').notNull(),
  type: text('type').notNull(),
  actor: text('actor'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('webnetshop_events_tenant_entity_idx').on(t.tenantId, t.entityType, t.entityId),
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
  categories, products, variants, prices, shippingOptions, carts, cartItems,
  orders, orderItems, returns, returnItems, notifications, stockMovements,
  webnetshopEvents, visualPreferences, emailOutbox,
};
