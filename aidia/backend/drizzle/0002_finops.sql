-- A1/A2/A3: metadado opaco de uso, guard local e painel semanal de FinOps.
-- Nenhum preço de modelo é calculado aqui: todo valor financeiro vem do Core.

ALTER TABLE aidia_usage
  ADD COLUMN workflow_ref text,
  ADD COLUMN origin_app_code text,
  ADD COLUMN unidade_negocio_ref text,
  ADD COLUMN task_type text,
  ADD COLUMN attempt integer NOT NULL DEFAULT 0,
  ADD COLUMN primary_error_code text,
  ADD COLUMN latency_ms integer,
  ADD CONSTRAINT aidia_usage_workflow_ref_check
    CHECK (workflow_ref IS NULL OR (length(workflow_ref) BETWEEN 1 AND 128)),
  ADD CONSTRAINT aidia_usage_origin_app_code_check
    CHECK (origin_app_code IS NULL OR origin_app_code ~ '^[A-Z][A-Z0-9_]{1,39}$'),
  ADD CONSTRAINT aidia_usage_unidade_negocio_ref_check
    CHECK (unidade_negocio_ref IS NULL OR (length(unidade_negocio_ref) BETWEEN 1 AND 128)),
  ADD CONSTRAINT aidia_usage_task_type_check
    CHECK (task_type IS NULL OR task_type ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+){0,2}$'),
  ADD CONSTRAINT aidia_usage_attempt_check CHECK (attempt >= 0),
  ADD CONSTRAINT aidia_usage_latency_ms_check CHECK (latency_ms IS NULL OR latency_ms >= 0);

CREATE INDEX aidia_usage_tenant_workflow_idx
  ON aidia_usage (tenant_id, workflow_ref) WHERE workflow_ref IS NOT NULL;
CREATE INDEX aidia_usage_tenant_origin_idx
  ON aidia_usage (tenant_id, origin_app_code, created_at DESC)
  WHERE origin_app_code IS NOT NULL;

-- Eventos de auditoria das negativas do guard. Append-only: sem updated_at.
CREATE TABLE aidia_guard_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  project_id uuid NOT NULL,
  origin_app_code text,
  task_type text,
  workflow_ref text,
  reason text NOT NULL CHECK (reason IN ('QUOTA_EXCEEDED', 'BLOCKED_LOOP')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX aidia_guard_events_tenant_created_idx
  ON aidia_guard_events (tenant_id, created_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['aidia_guard_events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format('GRANT SELECT, INSERT ON %I TO aidia_app', t);
  END LOOP;
END $$;

-- A view materializada não aplica RLS por si só: o endpoint do AIDIA filtra
-- explicitamente por tenant_id e a role de runtime recebe apenas SELECT.
CREATE MATERIALIZED VIEW mv_aidia_weekly_finops AS
WITH weekly AS (
  SELECT
    tenant_id,
    COALESCE(origin_app_code, project_id::text) AS app_code,
    COALESCE(task_type, capability) AS task_type,
    COUNT(*) AS total_requests,
    COUNT(DISTINCT workflow_ref) FILTER (WHERE workflow_ref IS NOT NULL) AS total_workflows,
    COUNT(DISTINCT project_id) AS active_projects,
    COALESCE(SUM(tokens), 0) AS sum_tokens,
    SUM(cost_internal_cents) FILTER (WHERE cost_internal_cents IS NOT NULL)
      AS weekly_cost_internal_cents,
    PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms) AS p95_latency_ms,
    COUNT(*) FILTER (WHERE attempt > 0) AS retry_count
  FROM aidia_usage
  WHERE created_at >= now() - interval '7 days'
  GROUP BY 1, 2, 3
),
monthly AS (
  SELECT
    tenant_id,
    COALESCE(origin_app_code, project_id::text) AS app_code,
    COALESCE(task_type, capability) AS task_type,
    SUM(cost_internal_cents) FILTER (WHERE cost_internal_cents IS NOT NULL)
      AS mtd_cost_internal_cents
  FROM aidia_usage
  WHERE created_at >= date_trunc('month', now())
  GROUP BY 1, 2, 3
),
blocked AS (
  SELECT
    tenant_id,
    COALESCE(origin_app_code, 'APLICOM_AIDIA') AS app_code,
    COALESCE(task_type, 'email.send') AS task_type,
    COUNT(*) AS blocked_count
  FROM aidia_guard_events
  WHERE created_at >= now() - interval '7 days'
  GROUP BY 1, 2, 3
)
SELECT
  w.tenant_id,
  w.app_code,
  w.task_type,
  w.total_requests,
  w.total_workflows,
  w.active_projects,
  w.sum_tokens,
  ROUND(w.weekly_cost_internal_cents::numeric / 100, 6) AS weekly_cost_brl,
  ROUND(m.mtd_cost_internal_cents::numeric / 100, 6) AS mtd_cost_brl,
  ROUND(
    (COALESCE(m.mtd_cost_internal_cents, 0)::numeric
      / GREATEST(EXTRACT(DAY FROM now()), 1)) * 30 / 100,
    6
  ) AS projected_month_end_brl,
  ROUND(w.p95_latency_ms::numeric, 0) AS p95_latency_ms,
  w.retry_count,
  COALESCE(b.blocked_count, 0) AS blocked_count,
  now() AS generated_at
FROM weekly w
LEFT JOIN monthly m
  ON m.tenant_id = w.tenant_id AND m.app_code = w.app_code AND m.task_type = w.task_type
LEFT JOIN blocked b
  ON b.tenant_id = w.tenant_id AND b.app_code = w.app_code AND b.task_type = w.task_type;

CREATE UNIQUE INDEX mv_aidia_weekly_finops_pk
  ON mv_aidia_weekly_finops (tenant_id, app_code, COALESCE(task_type, ''));

GRANT SELECT ON mv_aidia_weekly_finops TO aidia_app;
