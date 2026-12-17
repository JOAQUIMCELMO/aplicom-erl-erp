-- Padrão de outbox do ecossistema: registro local do efeito externo `email.send`,
-- com RLS por tenant e GRANT somente à role runtime.

CREATE TABLE email_outbox (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  aggregate_type text NOT NULL,
  aggregate_id text NOT NULL,
  evento text NOT NULL,
  idempotency_key text NOT NULL,
  status text NOT NULL CHECK (status IN ('pendente', 'publicado', 'falhou')),
  execution_id uuid,
  trace_id text,
  connector_version text,
  erro text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX email_outbox_tenant_idempotency_key_uq
  ON email_outbox (tenant_id, idempotency_key);
CREATE INDEX email_outbox_tenant_status_idx ON email_outbox (tenant_id, status);

ALTER TABLE email_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY p_tenant ON email_outbox
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);

GRANT SELECT, INSERT, UPDATE ON email_outbox TO clinic_app;
