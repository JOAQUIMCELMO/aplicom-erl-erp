-- Unicidade apenas entre registros ativos (soft delete).
-- uq_services_code_active e uq_capability_code_active já vêm do schema Drizzle.
CREATE UNIQUE INDEX uq_credential_active
  ON app_credentials (client_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX uq_permission_active
  ON service_permissions (tenant_id, app_id, capability_id, user_id)
  WHERE revoked_at IS NULL AND deleted_at IS NULL;

CREATE INDEX ix_exec_tenant_status ON executions (tenant_id, status, created_at DESC);
CREATE INDEX ix_usage_capability_time ON service_usage (capability_id, occurred_at DESC);
CREATE INDEX ix_outbox_retry ON outbox_events (status, next_attempt_at)
  WHERE status IN ('pending','failed');

-- Expiração de idempotência não entra em índice parcial: now() não é imutável.
-- Job de limpeza roda periodicamente:
DELETE FROM idempotency_records WHERE expires_at < now();
