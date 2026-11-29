import {
  boolean, index, integer, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

/** Toda tabela de domínio tem tenant_id. A política RLS usa essa coluna. */
export const mailboxes = pgTable('mailboxes', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  name: text('name').notNull(),
  address: text('address').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('mailboxes_tenant_address_uq').on(t.tenantId, t.address),
]);

export const domains = pgTable('domains', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  domain: text('domain').notNull(),
  status: text('status').notNull(),
  verifiedBy: text('verified_by'),
  evidence: text('evidence'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('domains_tenant_domain_uq').on(t.tenantId, t.domain),
]);

export const templates = pgTable('templates', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  name: text('name').notNull(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  version: integer('version').notNull(),
  status: text('status').notNull(),
  approvedBy: text('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('templates_tenant_name_version_uq').on(
    t.tenantId, t.name, t.version,
  ),
]);

export const campaigns = pgTable('campaigns', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  mailboxId: uuid('mailbox_id').notNull().references(() => mailboxes.id),
  domainId: uuid('domain_id').notNull().references(() => domains.id),
  templateId: uuid('template_id').notNull().references(() => templates.id),
  name: text('name').notNull(),
  status: text('status').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('campaigns_tenant_status_idx').on(t.tenantId, t.status),
]);

export const recipients = pgTable('recipients', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id),
  email: text('email').notNull(),
  optOut: boolean('opt_out').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('recipients_tenant_campaign_email_uq').on(
    t.tenantId, t.campaignId, t.email,
  ),
  index('recipients_tenant_campaign_idx').on(t.tenantId, t.campaignId),
]);

export const sends = pgTable('sends', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  campaignId: uuid('campaign_id').notNull().references(() => campaigns.id),
  recipientId: uuid('recipient_id').notNull().references(() => recipients.id),
  idempotencyKey: text('idempotency_key').notNull(),
  executionId: uuid('execution_id').notNull(),
  traceId: text('trace_id').notNull(),
  connectorVersion: text('connector_version'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('sends_tenant_idempotency_key_uq').on(t.tenantId, t.idempotencyKey),
  index('sends_tenant_campaign_idx').on(t.tenantId, t.campaignId),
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
  mailboxes,
  domains,
  templates,
  campaigns,
  recipients,
  sends,
  visualPreferences,
  emailOutbox,
};
