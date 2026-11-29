import { sql } from 'drizzle-orm';
import {
  pgTable, pgEnum, uuid, text, varchar, boolean, integer, bigint,
  jsonb, timestamp, customType, uniqueIndex, index,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { uuidv7 as newId } from 'uuidv7';

const uid = customType<{ data: string; driverData: string }>({
  dataType: () => 'uuid',
});
const pk = () => uid('id').primaryKey().$defaultFn(() => newId());

const ts = {
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
};
const del = { deletedAt: timestamp('deleted_at', { withTimezone: true }) };

export const tenantStatus = pgEnum('tenant_status', ['active', 'suspended']);
export const appStatus = pgEnum('app_status', ['active', 'suspended']);
export const userStatus = pgEnum('user_status', ['active', 'suspended']);
export const subjectType = pgEnum('subject_type', ['user', 'app']);
export const authProviderType = pgEnum('auth_provider_type', ['oidc', 'saml']);
export const universalidade = pgEnum('universalidade', ['candidata', 'universal']);
export const capabilityStatus = pgEnum('capability_status', ['draft', 'homologated', 'published', 'suspended']);
export const providerKind = pgEnum('provider_kind', ['erl', 'external']);
export const connectorType = pgEnum('connector_type', ['rest', 'graphql', 'webhook', 'soap', 'file', 'internal']);
export const authType = pgEnum('auth_type', ['none', 'api_key', 'oauth2', 'basic', 'mtls', 'bearer']);
export const connectorStatus = pgEnum('connector_status', ['development', 'homologation', 'published', 'active', 'suspended', 'deprecated']);
export const integrationStatus = pgEnum('integration_status', ['active', 'suspended']);
export const planStatus = pgEnum('plan_status', ['active', 'inactive']);
export const executionStatus = pgEnum('execution_status', ['queued', 'running', 'completed', 'failed', 'cancelled']);
export const outboxStatus = pgEnum('outbox_status', ['pending', 'published', 'failed', 'dead']);
export const webhookStatus = pgEnum('webhook_status', ['received', 'processed', 'failed', 'duplicate']);
export const secretStatus = pgEnum('secret_status', ['active', 'rotated', 'revoked']);
export const actorType = pgEnum('actor_type', ['user', 'app', 'admin', 'system']);

/* ---------- identidade e tenants ---------- */

export const tenants = pgTable('tenants', {
  id: pk(),
  slug: varchar('slug', { length: 64 }).notNull(),
  name: text('name').notNull(),
  status: tenantStatus('status').default('active').notNull(),
  auditRetentionDays: integer('audit_retention_days').default(1825).notNull(),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_tenant_slug_active').on(t.slug).where(sql`deleted_at is null`)]);

export const apps = pgTable('apps', {
  id: pk(),
  code: varchar('code', { length: 64 }).notNull(),
  name: text('name').notNull(),
  status: appStatus('status').default('active').notNull(),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_app_code_active').on(t.code).where(sql`deleted_at is null`)]);

export const appTenants = pgTable('app_tenants', {
  id: pk(),
  appId: uuid('app_id').references(() => apps.id).notNull(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  status: integrationStatus('status').default('active').notNull(),
  enabledBy: uuid('enabled_by'),
  enabledAt: timestamp('enabled_at', { withTimezone: true }),
  ...ts,
}, (t) => [uniqueIndex('uq_app_tenant').on(t.appId, t.tenantId)]);

export const users = pgTable('users', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  name: text('name').notNull(),
  passwordHash: text('password_hash'),
  status: userStatus('status').default('active').notNull(),
  mfaEnabled: boolean('mfa_enabled').default(false).notNull(),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_user_email_tenant').on(t.tenantId, t.email).where(sql`deleted_at is null`)]);

export const userSessions = pgTable('user_sessions', {
  id: pk(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  refreshTokenHash: text('refresh_token_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  userAgent: text('user_agent'),
  ipHash: text('ip_hash'),
  ...ts,
});

export const appCredentials = pgTable('app_credentials', {
  id: pk(),
  appId: uuid('app_id').references(() => apps.id).notNull(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  clientId: varchar('client_id', { length: 128 }).notNull(),
  secretHash: text('secret_hash').notNull(),
  version: integer('version').default(1).notNull(),
  rotatedAt: timestamp('rotated_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  ...ts,
}, (t) => [uniqueIndex('uq_client_id').on(t.clientId)]);

export const revokedJti = pgTable('revoked_jti', {
  jti: text('jti').primaryKey(),
  subjectType: subjectType('subject_type').notNull(),
  subjectId: uuid('subject_id').notNull(),
  tenantId: uuid('tenant_id').references(() => tenants.id),
  revokedAt: timestamp('revoked_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, (t) => [index('ix_revoked_jti_expires').on(t.expiresAt)]);

/**
 * Contadores de tentativas de autenticação (A05). Tabela global, sem tenant_id:
 * o identificador é um hash, nunca IP ou e-mail em claro (LGPD).
 */
export const authRateLimits = pgTable('auth_rate_limits', {
  id: pk(),
  bucket: varchar('bucket', { length: 32 }).notNull(),
  identifierHash: varchar('identifier_hash', { length: 64 }).notNull(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  count: integer('count').default(0).notNull(),
  ...ts,
}, (t) => [uniqueIndex('uq_auth_rate_limit').on(t.bucket, t.identifierHash)]);

export const authProviders = pgTable('auth_providers', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  type: authProviderType('type').notNull(),
  issuer: text('issuer').notNull(),
  clientId: text('client_id').notNull(),
  config: jsonb('config').notNull(),
  status: integrationStatus('status').default('active').notNull(),
  ...ts,
});

export const userMfa = pgTable('user_mfa', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  secretEncrypted: text('secret_encrypted').notNull(),
  backupCodesHash: text('backup_codes_hash'),
  enabledAt: timestamp('enabled_at', { withTimezone: true }),
  ...ts,
});

/* ---------- catálogo global ---------- */

export const providers = pgTable('providers', {
  id: pk(),
  code: varchar('code', { length: 64 }).notNull(),
  name: text('name').notNull(),
  kind: providerKind('kind').notNull(),
  documentationUrl: text('documentation_url'),
  status: integrationStatus('status').default('active').notNull(),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_provider_code_active').on(t.code).where(sql`deleted_at is null`)]);

export const serviceCategories = pgTable('service_categories', {
  id: pk(),
  code: varchar('code', { length: 64 }).notNull(),
  name: text('name').notNull(),
  parentId: uuid('parent_id').references((): AnyPgColumn => serviceCategories.id),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_category_code_active').on(t.code).where(sql`deleted_at is null`)]);

export const services = pgTable('services', {
  id: pk(),
  code: varchar('code', { length: 64 }).notNull(),
  categoryId: uuid('category_id').references(() => serviceCategories.id).notNull(),
  universalidade: universalidade('universalidade').default('candidata').notNull(),
  promotedBy: uuid('promoted_by'),
  promotedAt: timestamp('promoted_at', { withTimezone: true }),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_service_code_active').on(t.code).where(sql`deleted_at is null`)]);

export const serviceFunctions = pgTable('service_functions', {
  id: pk(),
  serviceId: uuid('service_id').references(() => services.id).notNull(),
  code: varchar('code', { length: 64 }).notNull(),
  name: text('name').notNull(),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_function_code').on(t.serviceId, t.code).where(sql`deleted_at is null`)]);

export const capabilities = pgTable('capabilities', {
  id: pk(),
  serviceId: uuid('service_id').references(() => services.id).notNull(),
  functionId: uuid('function_id').references(() => serviceFunctions.id).notNull(),
  code: varchar('code', { length: 128 }).notNull(),
  status: capabilityStatus('status').default('draft').notNull(),
  version: integer('version').default(1).notNull(),
  promotedBy: uuid('promoted_by'),
  promotedAt: timestamp('promoted_at', { withTimezone: true }),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_capability_code_active').on(t.code).where(sql`deleted_at is null`)]);

export const connectors = pgTable('connectors', {
  id: pk(),
  code: varchar('code', { length: 64 }).notNull(),
  providerId: uuid('provider_id').references(() => providers.id),
  type: connectorType('type').notNull(),
  authType: authType('auth_type').notNull(),
  status: connectorStatus('status').default('development').notNull(),
  currentVersionId: uuid('current_version_id'),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_connector_code_active').on(t.code).where(sql`deleted_at is null`)]);

export const connectorVersions = pgTable('connector_versions', {
  id: pk(),
  connectorId: uuid('connector_id').references(() => connectors.id).notNull(),
  version: varchar('version', { length: 32 }).notNull(),
  manifest: jsonb('manifest').notNull(),
  checksum: text('checksum').notNull(),
  status: connectorStatus('status').default('homologation').notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  publishedBy: uuid('published_by'),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_connector_version').on(t.connectorId, t.version)]);

export const connectorOperations = pgTable('connector_operations', {
  id: pk(),
  connectorVersionId: uuid('connector_version_id').references(() => connectorVersions.id).notNull(),
  capabilityId: uuid('capability_id').references(() => capabilities.id).notNull(),
  code: varchar('code', { length: 64 }).notNull(),
  inputSchema: jsonb('input_schema').notNull(),
  outputSchema: jsonb('output_schema').notNull(),
  timeoutMs: integer('timeout_ms').default(5000).notNull(),
  retryPolicy: jsonb('retry_policy').notNull(),
  idempotencyRequired: boolean('idempotency_required').default(true).notNull(),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_operation_code').on(t.connectorVersionId, t.code)]);

export const connectorConfigurations = pgTable('connector_configurations', {
  id: pk(),
  connectorVersionId: uuid('connector_version_id').references(() => connectorVersions.id).notNull(),
  tenantId: uuid('tenant_id').references(() => tenants.id),
  config: jsonb('config').notNull(),
  secretRefs: jsonb('secret_refs').notNull(),
  status: integrationStatus('status').default('active').notNull(),
  ...ts, ...del,
});

export const promotionLogs = pgTable('promotion_logs', {
  id: pk(),
  capabilityId: uuid('capability_id').references(() => capabilities.id).notNull(),
  fromState: text('from_state').notNull(),
  toState: text('to_state').notNull(),
  promotedBy: uuid('promoted_by').notNull(),
  justification: text('justification').notNull(),
  homologatedAt: timestamp('homologated_at', { withTimezone: true }).defaultNow().notNull(),
  createdAt: ts.createdAt,
});

/* ---------- autorização, planos e habilitação ---------- */

export const plans = pgTable('plans', {
  id: pk(),
  code: varchar('code', { length: 64 }).notNull(),
  name: text('name').notNull(),
  priceCents: bigint('price_cents', { mode: 'number' }).notNull(),
  status: planStatus('status').default('active').notNull(),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_plan_code_active').on(t.code).where(sql`deleted_at is null`)]);

export const tenantPlans = pgTable('tenant_plans', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  planId: uuid('plan_id').references(() => plans.id).notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  status: integrationStatus('status').default('active').notNull(),
  ...ts,
});

export const servicePlans = pgTable('service_plans', {
  id: pk(),
  planId: uuid('plan_id').references(() => plans.id).notNull(),
  capabilityId: uuid('capability_id').references(() => capabilities.id).notNull(),
  includedLimit: integer('included_limit').notNull(),
  costInternalCents: bigint('cost_internal_cents', { mode: 'number' }).notNull(),
  chargeAllocatedCents: bigint('charge_allocated_cents', { mode: 'number' }).notNull(),
  overageAllowed: boolean('overage_allowed').default(false).notNull(),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_plan_capability').on(t.planId, t.capabilityId).where(sql`deleted_at is null`)]);

export const servicePermissions = pgTable('service_permissions', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  appId: uuid('app_id').references(() => apps.id).notNull(),
  capabilityId: uuid('capability_id').references(() => capabilities.id).notNull(),
  userId: uuid('user_id').references(() => users.id),
  grantedBy: uuid('granted_by').notNull(),
  grantedAt: timestamp('granted_at', { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  ...ts, ...del,
});

export const appCapabilities = pgTable('app_capabilities', {
  id: pk(),
  appId: uuid('app_id').references(() => apps.id).notNull(),
  capabilityId: uuid('capability_id').references(() => capabilities.id).notNull(),
  status: integrationStatus('status').default('active').notNull(),
  ...ts,
}, (t) => [uniqueIndex('uq_app_capability').on(t.appId, t.capabilityId)]);

export const tenantIntegrations = pgTable('tenant_integrations', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  connectorVersionId: uuid('connector_version_id').references(() => connectorVersions.id).notNull(),
  status: integrationStatus('status').default('active').notNull(),
  enabledBy: uuid('enabled_by').notNull(),
  enabledAt: timestamp('enabled_at', { withTimezone: true }).defaultNow().notNull(),
  suspendedAt: timestamp('suspended_at', { withTimezone: true }),
  ...ts, ...del,
}, (t) => [uniqueIndex('uq_tenant_connector_active').on(t.tenantId, t.connectorVersionId).where(sql`deleted_at is null`)]);

/* ---------- execução e medição ---------- */

export const executions = pgTable('executions', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  appId: uuid('app_id').references(() => apps.id).notNull(),
  userId: uuid('user_id').references(() => users.id),
  capabilityId: uuid('capability_id').references(() => capabilities.id).notNull(),
  /** Nome histórico da capacidade: auditoria sobrevive a mudança no catálogo. */
  capabilityCode: varchar('capability_code', { length: 128 }),
  connectorOperationId: uuid('connector_operation_id').references(() => connectorOperations.id),
  connectorVersionId: uuid('connector_version_id').references(() => connectorVersions.id),
  idempotencyKey: text('idempotency_key').notNull(),
  status: executionStatus('status').default('queued').notNull(),
  requestHash: text('request_hash').notNull(),
  inputRedacted: jsonb('input_redacted'),
  traceId: text('trace_id').notNull(),
  errorCode: text('error_code'),
  durationMs: integer('duration_ms'),
  retryCount: integer('retry_count').default(0).notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  ...ts,
}, (t) => [
  index('ix_exec_tenant_created').on(t.tenantId, t.createdAt),
  index('ix_exec_trace').on(t.traceId),
]);

export const idempotencyRecords = pgTable('idempotency_records', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  appId: uuid('app_id').references(() => apps.id).notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  executionId: uuid('execution_id').references(() => executions.id).notNull(),
  requestHash: text('request_hash').notNull(),
  responseSnapshot: jsonb('response_snapshot').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: ts.createdAt,
}, (t) => [uniqueIndex('uq_idem').on(t.tenantId, t.appId, t.idempotencyKey)]);

export const outboxEvents = pgTable('outbox_events', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  aggregateType: text('aggregate_type').notNull(),
  aggregateId: uuid('aggregate_id').notNull(),
  eventType: text('event_type').notNull(),
  payload: jsonb('payload').notNull(),
  status: outboxStatus('status').default('pending').notNull(),
  attempts: integer('attempts').default(0).notNull(),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  ...ts,
}, (t) => [index('ix_outbox_pending').on(t.status, t.nextAttemptAt)]);

export const serviceUsage = pgTable('service_usage', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  appId: uuid('app_id').references(() => apps.id).notNull(),
  capabilityId: uuid('capability_id').references(() => capabilities.id).notNull(),
  executionId: uuid('execution_id').references(() => executions.id).notNull(),
  quantity: integer('quantity').default(1).notNull(),
  costInternalCents: bigint('cost_internal_cents', { mode: 'number' }).notNull(),
  chargeAllocatedCents: bigint('charge_allocated_cents', { mode: 'number' }).notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
  createdAt: ts.createdAt,
}, (t) => [index('ix_usage_tenant_time').on(t.tenantId, t.occurredAt)]);

export const quotaCounters = pgTable('quota_counters', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  appId: uuid('app_id').references(() => apps.id).notNull(),
  capabilityId: uuid('capability_id').references(() => capabilities.id).notNull(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  windowEnd: timestamp('window_end', { withTimezone: true }).notNull(),
  used: integer('used').default(0).notNull(),
  limitOverride: integer('limit_override'),
  ...ts,
}, (t) => [uniqueIndex('uq_quota').on(t.tenantId, t.appId, t.capabilityId, t.windowStart)]);

export const webhookEvents = pgTable('webhook_events', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  providerId: uuid('provider_id').references(() => providers.id),
  connectorId: uuid('connector_id').references(() => connectors.id),
  externalEventId: text('external_event_id').notNull(),
  signatureValid: boolean('signature_valid').default(false).notNull(),
  payload: jsonb('payload').notNull(),
  status: webhookStatus('status').default('received').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
}, (t) => [uniqueIndex('uq_webhook_event').on(t.providerId, t.externalEventId)]);

/* ---------- segurança e governança ---------- */

export const secrets = pgTable('secrets', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id),
  connectorId: uuid('connector_id').references(() => connectors.id).notNull(),
  version: integer('version').notNull(),
  encryptedValue: text('encrypted_value').notNull(),
  keyId: text('key_id').notNull(),
  status: secretStatus('status').default('active').notNull(),
  rotatedAt: timestamp('rotated_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdBy: uuid('created_by').notNull(),
  ...ts, ...del,
});

export const auditLogs = pgTable('audit_logs', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id),
  actorType: actorType('actor_type').notNull(),
  actorId: uuid('actor_id'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id'),
  before: jsonb('before'),
  after: jsonb('after'),
  traceId: text('trace_id'),
  createdAt: ts.createdAt,
}, (t) => [index('ix_audit_tenant_created').on(t.tenantId, t.createdAt)]);

export const pdpDisagreements = pgTable('pdp_disagreements', {
  id: pk(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  executionId: uuid('execution_id').references(() => executions.id),
  layer1Result: text('layer1_result').notNull(),
  layer2Result: text('layer2_result').notNull(),
  reasons: jsonb('reasons').notNull(),
  createdAt: ts.createdAt,
});
