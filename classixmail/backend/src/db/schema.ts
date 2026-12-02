import { sql } from 'drizzle-orm';
import {
  boolean, customType, index, integer, jsonb, pgTable, text,
  timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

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

/** Conta de e-mail conectada. A credencial real vive apenas no Core. */
export const emailAccounts = pgTable('email_accounts', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  provider: text('provider').notNull(),
  providerDisplayName: text('provider_display_name').notNull(),
  externalAccountRef: text('external_account_ref').notNull(),
  secretRef: text('secret_ref').notNull(),
  status: text('status').notNull().default('active'),
  lastSyncCursor: text('last_sync_cursor'),
  lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('email_accounts_tenant_provider_ref_uq')
    .on(t.tenantId, t.provider, t.externalAccountRef),
]);

/** Cadastro de fábricas, pessoas e o fallback Diversos. */
export const classifications = pgTable('classifications', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  tipo: text('tipo').notNull(),
  nomeCurto: text('nome_curto').notNull(),
  nomeExibicao: text('nome_exibicao').notNull(),
  regras: jsonb('regras').$type<Record<string, unknown>>().notNull().default({}),
  ativo: boolean('ativo').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('classifications_tenant_nome_curto_uq')
    .on(t.tenantId, sql`lower(${t.nomeCurto})`),
]);

/** Cópia fiel e imutável da mensagem original. */
export const archivedMessages = pgTable('archived_messages', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  accountId: uuid('account_id').notNull().references(() => emailAccounts.id),
  provider: text('provider').notNull(),
  providerDisplayName: text('provider_display_name').notNull(),
  externalMessageId: text('external_message_id').notNull(),
  rawMessage: bytea('raw_message').notNull(),
  rawSha256: text('raw_sha256').notNull(),
  subject: text('subject').notNull().default(''),
  fromAddress: text('from_address').notNull().default(''),
  fromName: text('from_name'),
  toAddresses: jsonb('to_addresses').$type<string[]>().notNull().default([]),
  ccAddresses: jsonb('cc_addresses').$type<string[]>().notNull().default([]),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  receivedAt: timestamp('received_at', { withTimezone: true }),
  bodyText: text('body_text'),
  bodyHtml: text('body_html'),
  headers: jsonb('headers').$type<Record<string, string>>().notNull().default({}),
  hasAttachments: boolean('has_attachments').notNull().default(false),
  attachmentCount: integer('attachment_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('archived_messages_tenant_account_external_uq')
    .on(t.tenantId, t.accountId, t.externalMessageId),
  index('archived_messages_tenant_provider_idx').on(t.tenantId, t.provider),
  index('archived_messages_tenant_sha_idx').on(t.tenantId, t.rawSha256),
  index('archived_messages_tenant_created_idx').on(t.tenantId, t.createdAt),
]);

export const attachments = pgTable('attachments', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  messageId: uuid('message_id').notNull().references(() => archivedMessages.id),
  filename: text('filename').notNull(),
  contentType: text('content_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256: text('sha256').notNull(),
  content: bytea('content').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('attachments_tenant_message_idx').on(t.tenantId, t.messageId),
]);

/** Etiqueta curta, social e editável; separada do original imutável. */
export const messageAnnotations = pgTable('message_annotations', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  messageId: uuid('message_id').notNull().references(() => archivedMessages.id),
  classificationId: uuid('classification_id').references(() => classifications.id),
  etiqueta: text('etiqueta').notNull(),
  etiquetaManual: boolean('etiqueta_manual').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('message_annotations_message_uq').on(t.messageId),
  index('message_annotations_tenant_etiqueta_idx').on(t.tenantId, t.etiqueta),
  index('message_annotations_tenant_classification_idx')
    .on(t.tenantId, t.classificationId),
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
  emailAccounts,
  classifications,
  archivedMessages,
  attachments,
  messageAnnotations,
};
