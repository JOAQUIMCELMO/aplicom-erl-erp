-- A4/A5/A6: quality_score informado pelo Core, teto mensal por tenant e
-- integridade financeira. Nenhum preço ou custo é calculado no AIDIA.

ALTER TABLE aidia_usage
  ADD COLUMN quality_score double precision,
  ADD CONSTRAINT aidia_usage_quality_score_check
    CHECK (quality_score IS NULL OR (quality_score >= 0 AND quality_score <= 100)),
  ADD CONSTRAINT aidia_usage_custo_nao_negativo
    CHECK (cost_internal_cents IS NULL OR cost_internal_cents >= 0),
  ADD CONSTRAINT aidia_usage_charge_nao_negativa
    CHECK (charge_allocated_cents IS NULL OR charge_allocated_cents >= 0);

-- A5: limite por cliente ativo, além da cota por app/projeto (A2).
CREATE TABLE aidia_tenant_limits (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL UNIQUE,
  monthly_budget_cents integer NOT NULL CHECK (monthly_budget_cents > 0),
  alert_pct integer NOT NULL CHECK (alert_pct BETWEEN 1 AND 100),
  on_limit_action text NOT NULL
    CHECK (on_limit_action IN ('block', 'degrade_to_economy')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE aidia_tenant_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE aidia_tenant_limits FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  EXECUTE $p$
    CREATE POLICY p_tenant ON aidia_tenant_limits
    USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
    WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
  $p$;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON aidia_tenant_limits TO aidia_app;
