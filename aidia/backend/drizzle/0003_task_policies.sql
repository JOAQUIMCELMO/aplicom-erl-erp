-- A7: política de circuit breaker por app/task, com sobrescrita por tenant.
-- Os valores padrão de engenharia vivem no código do AIDIA; esta tabela é opcional.

CREATE TABLE aidia_task_policies (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  app_code text NOT NULL CHECK (app_code ~ '^[A-Z][A-Z0-9_]{1,39}$'),
  task_type text NOT NULL CHECK (task_type ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+){0,2}$'),
  max_steps integer NOT NULL CHECK (max_steps BETWEEN 1 AND 1000),
  max_cost_cents integer NOT NULL CHECK (max_cost_cents BETWEEN 1 AND 100000000),
  alert_pct integer NOT NULL CHECK (alert_pct BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT aidia_task_policies_unico UNIQUE (tenant_id, app_code, task_type)
);

ALTER TABLE aidia_task_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE aidia_task_policies FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  EXECUTE $p$
    CREATE POLICY p_tenant ON aidia_task_policies
    USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
    WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
  $p$;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON aidia_task_policies TO aidia_app;
