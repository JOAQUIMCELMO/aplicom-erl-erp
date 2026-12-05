import {
  boolean, doublePrecision, index, integer, pgTable, text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

/** Toda tabela de domínio tem tenant_id; a política RLS usa essa coluna. */
const tempo = { withTimezone: true } as const;

export const plans = pgTable('aidia_plans', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  requestLimit: integer('request_limit').notNull(),
  tokenLimit: integer('token_limit').notNull(),
  priceCents: integer('price_cents').notNull(),
  billingPeriod: text('billing_period').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('aidia_plans_tenant_code_uq').on(t.tenantId, t.code),
  index('aidia_plans_tenant_idx').on(t.tenantId),
]);

export const subscriptions = pgTable('aidia_subscriptions', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  planId: uuid('plan_id').notNull().references(() => plans.id),
  pendingPlanId: uuid('pending_plan_id').references(() => plans.id),
  status: text('status').notNull().default('ativa'),
  startsAt: timestamp('starts_at', tempo).notNull().defaultNow(),
  renewsAt: timestamp('renews_at', tempo).notNull(),
  effectiveChangeAt: timestamp('effective_change_at', tempo),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('aidia_subscriptions_tenant_uq').on(t.tenantId),
]);

export const projectQuotas = pgTable('aidia_project_quotas', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  subscriptionId: uuid('subscription_id').notNull().references(() => subscriptions.id),
  projectId: uuid('project_id').notNull(),
  requestLimit: integer('request_limit').notNull(),
  tokenLimit: integer('token_limit').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('aidia_project_quotas_tenant_project_uq').on(t.tenantId, t.projectId),
  index('aidia_project_quotas_tenant_sub_idx').on(t.tenantId, t.subscriptionId),
]);

export const usage = pgTable('aidia_usage', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  projectId: uuid('project_id').notNull(),
  subscriptionId: uuid('subscription_id').notNull().references(() => subscriptions.id),
  capability: text('capability').notNull(),
  executionId: uuid('execution_id').notNull(),
  traceId: text('trace_id').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  tokens: integer('tokens').notNull().default(0),
  costInternalCents: integer('cost_internal_cents'),
  chargeAllocatedCents: integer('charge_allocated_cents'),
  /** Metadado opaco: sem PII, sem preço calculado localmente. */
  workflowRef: text('workflow_ref'),
  originAppCode: text('origin_app_code'),
  unidadeNegocioRef: text('unidade_negocio_ref'),
  taskType: text('task_type'),
  attempt: integer('attempt').notNull().default(0),
  primaryErrorCode: text('primary_error_code'),
  latencyMs: integer('latency_ms'),
  /** A4: qualidade informada pelo Core; nunca calculada ou estimada no AIDIA. */
  qualityScore: doublePrecision('quality_score'),
  /** Protocolo de controle aplicado na decisão (5 códigos), sempre escolhido pelo AIDIA. */
  codigoControle: text('codigo_controle'),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('aidia_usage_tenant_idempotency_uq').on(t.tenantId, t.idempotencyKey),
  uniqueIndex('aidia_usage_tenant_execution_uq').on(t.tenantId, t.executionId),
  index('aidia_usage_tenant_project_idx').on(t.tenantId, t.projectId),
  index('aidia_usage_tenant_created_idx').on(t.tenantId, t.createdAt),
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

/** Auditoria append-only das negativas do guard local (cota e circuit breaker). */
export const guardEvents = pgTable('aidia_guard_events', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  projectId: uuid('project_id').notNull(),
  originAppCode: text('origin_app_code'),
  taskType: text('task_type'),
  workflowRef: text('workflow_ref'),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
}, (t) => [
  index('aidia_guard_events_tenant_created_idx').on(t.tenantId, t.createdAt),
]);

/** A7: limites por app/task sobrescrevem os padrões globais do guard. */
export const taskPolicies = pgTable('aidia_task_policies', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  appCode: text('app_code').notNull(),
  taskType: text('task_type').notNull(),
  maxSteps: integer('max_steps').notNull(),
  maxCostCents: integer('max_cost_cents').notNull(),
  alertPct: integer('alert_pct').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('aidia_task_policies_unico').on(t.tenantId, t.appCode, t.taskType),
]);

/** A5: teto mensal do cliente ativo, além da cota por app/projeto (A2). */
export const tenantLimits = pgTable('aidia_tenant_limits', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  monthlyBudgetCents: integer('monthly_budget_cents').notNull(),
  alertPct: integer('alert_pct').notNull(),
  onLimitAction: text('on_limit_action').notNull(),
  createdAt: timestamp('created_at', tempo).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', tempo).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('aidia_tenant_limits_tenant_uq').on(t.tenantId),
]);

export const schema = {
  plans, subscriptions, projectQuotas, usage, emailOutbox, guardEvents, taskPolicies,
  tenantLimits,
};
