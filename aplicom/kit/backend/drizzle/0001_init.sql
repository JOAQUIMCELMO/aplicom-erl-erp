-- Kit canônico __NOME__: role própria sem BYPASSRLS, tabelas com tenant_id,
-- RLS habilitada e forçada, política fail-closed por tenant e GRANT à role.
-- Nunca usar a role de migração/admin no runtime do app.
ALTER ROLE __ROLE__ NOBYPASSRLS;

CREATE TABLE registros (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  titulo text NOT NULL,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX registros_tenant_idempotency_key_uq
  ON registros (tenant_id, idempotency_key);

CREATE TABLE email_outbox (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  aggregate_type text NOT NULL,
  aggregate_id text NOT NULL,
  evento text NOT NULL CHECK (evento = 'email.send'),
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
CREATE INDEX email_outbox_tenant_status_idx
  ON email_outbox (tenant_id, status);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['registros', 'email_outbox'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO __ROLE__', t
    );
  END LOOP;
END $$;
