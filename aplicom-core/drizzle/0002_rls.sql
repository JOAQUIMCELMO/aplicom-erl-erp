-- Isolamento por tenant (D3). Fail-closed: sem contexto => zero linhas.
DO $$
DECLARE t text; col text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tenants','app_tenants','users','user_sessions','app_credentials',
    'revoked_jti','auth_providers','user_mfa','connector_configurations',
    'tenant_integrations','tenant_plans','service_permissions',
    'executions','idempotency_records','outbox_events','service_usage',
    'quota_counters','webhook_events','secrets','audit_logs','pdp_disagreements'
  ] LOOP
    col := CASE WHEN t = 'tenants' THEN 'id' ELSE 'tenant_id' END;

    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (%I = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (%I = current_setting('app.current_tenant', true)::uuid)
    $p$, t, col, col);
  END LOOP;
END $$;
