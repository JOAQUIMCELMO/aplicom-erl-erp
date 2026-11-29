-- APLICOM AIDIA — esquema inicial (APLICOM_DADOS_V1).
-- Domínio da AIDIA: planos, assinaturas, rateio por projeto e consumo.
-- Nenhuma chave de provedor, nenhum modelo e nenhuma integração externa.

CREATE TABLE IF NOT EXISTS aidia_plans (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  request_limit integer NOT NULL,
  token_limit integer NOT NULL,
  price_cents integer NOT NULL,
  billing_period text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS aidia_plans_tenant_code_uq
  ON aidia_plans (tenant_id, code);
CREATE INDEX IF NOT EXISTS aidia_plans_tenant_idx
  ON aidia_plans (tenant_id);

CREATE TABLE IF NOT EXISTS aidia_subscriptions (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  plan_id uuid NOT NULL REFERENCES aidia_plans (id),
  pending_plan_id uuid REFERENCES aidia_plans (id),
  status text NOT NULL DEFAULT 'ativa',
  starts_at timestamptz NOT NULL DEFAULT now(),
  renews_at timestamptz NOT NULL,
  effective_change_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS aidia_subscriptions_tenant_uq
  ON aidia_subscriptions (tenant_id);

CREATE TABLE IF NOT EXISTS aidia_project_quotas (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  subscription_id uuid NOT NULL REFERENCES aidia_subscriptions (id),
  project_id uuid NOT NULL,
  request_limit integer NOT NULL,
  token_limit integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS aidia_project_quotas_tenant_project_uq
  ON aidia_project_quotas (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS aidia_project_quotas_tenant_sub_idx
  ON aidia_project_quotas (tenant_id, subscription_id);

CREATE TABLE IF NOT EXISTS aidia_usage (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  subscription_id uuid NOT NULL REFERENCES aidia_subscriptions (id),
  capability text NOT NULL,
  execution_id uuid NOT NULL,
  trace_id text NOT NULL,
  idempotency_key text NOT NULL,
  tokens integer NOT NULL DEFAULT 0,
  cost_internal_cents integer,
  charge_allocated_cents integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS aidia_usage_tenant_idempotency_uq
  ON aidia_usage (tenant_id, idempotency_key);
CREATE UNIQUE INDEX IF NOT EXISTS aidia_usage_tenant_execution_uq
  ON aidia_usage (tenant_id, execution_id);
CREATE INDEX IF NOT EXISTS aidia_usage_tenant_project_idx
  ON aidia_usage (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS aidia_usage_tenant_created_idx
  ON aidia_usage (tenant_id, created_at);

-- Isolamento por tenant (D3, DB-003). Fail-closed: sem contexto => zero linhas.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'aidia_plans', 'aidia_subscriptions', 'aidia_project_quotas', 'aidia_usage'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I TO aidia_app', t);
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA public TO aidia_app;
