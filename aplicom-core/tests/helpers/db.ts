import { sql } from 'drizzle-orm';
import { adminDb } from '../../src/db/client.js';

export { adminDb };
export { tenantDb } from '../../src/db/tenant-transaction.js';

export async function resetDb() {
  await adminDb.execute(sql`
    TRUNCATE TABLE
      pdp_disagreements, audit_logs, service_usage, idempotency_records,
      auth_rate_limits,
      outbox_events, webhook_events, quota_counters, executions,
      tenant_integrations, service_permissions, app_capabilities,
      tenant_plans, service_plans, plans, connector_configurations,
      connector_operations, connector_versions, connectors, capabilities,
      service_functions, services, service_categories, providers,
      user_mfa, auth_providers, revoked_jti, user_sessions,
      app_credentials, app_tenants, users, apps, tenants
    RESTART IDENTITY CASCADE
  `);
}
