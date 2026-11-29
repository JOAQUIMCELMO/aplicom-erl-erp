-- Runtime nunca escreve catálogo global (D19).
GRANT USAGE ON SCHEMA public TO aplicom_runtime, aplicom_admin;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO aplicom_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO aplicom_runtime;

REVOKE INSERT, UPDATE, DELETE ON
  apps, providers, service_categories, services, service_functions,
  capabilities, connectors, connector_versions, connector_operations,
  plans, service_plans, app_capabilities, promotion_logs
FROM aplicom_runtime;

GRANT ALL ON ALL TABLES IN SCHEMA public TO aplicom_admin;

-- Append-only (D20).
REVOKE UPDATE, DELETE ON audit_logs, service_usage FROM aplicom_runtime, aplicom_admin;
REVOKE ALL ON secrets FROM PUBLIC;
