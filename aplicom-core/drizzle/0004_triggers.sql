CREATE OR REPLACE FUNCTION fn_set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION fn_deny_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_audit_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION fn_deny_mutation();

CREATE TRIGGER trg_usage_immutable
  BEFORE UPDATE OR DELETE ON service_usage
  FOR EACH ROW EXECUTE FUNCTION fn_deny_mutation();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tenants','apps','app_tenants','users','user_sessions','app_credentials',
    'auth_providers','user_mfa','providers','service_categories','services',
    'service_functions','capabilities','connectors','connector_versions',
    'connector_operations','connector_configurations','plans','tenant_plans',
    'service_plans','service_permissions','app_capabilities',
    'tenant_integrations','executions','outbox_events','quota_counters','secrets'
  ] LOOP
    EXECUTE format($p$
      CREATE TRIGGER trg_updated_at BEFORE UPDATE ON %I
      FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at()
    $p$, t);
  END LOOP;
END $$;
