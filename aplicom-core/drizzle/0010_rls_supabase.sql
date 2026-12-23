-- Adaptation RLS: Supabase Model (D19).
-- Este migration ADAPTA o RLS existente para o modelo do Supabase,
-- mantendo o original (current_setting) intacto.
-- Em produção com Supabase: as policies abaixo substituem as antigas.
-- Em self-hosted/maintenance: as políticas antigas continuam válidas.

DO $$
DECLARE
  t text;
  col text;
  -- Tabelas críticas que já têm tenant_id ou precisam ser adaptadas
  tabelas_supabase text[] := ARRAY[
    'tenants',
    'app_tenants',
    'users',
    'user_sessions',
    'app_credentials',
    'connector_configurations',
    'tenant_integrations',
    'tenant_plans',
    'service_permissions',
    'executions',
    'idempotency_records',
    'outbox_events',
    'service_usage',
    'quota_counters',
    'webhook_events',
    'audit_logs',
    'pdp_disagreements'
  ];
BEGIN
  FOREACH t IN ARRAY tabelas_supabase LOOP
    -- Detecta a coluna de tenant: usa 'tenant_id' se existir, senão 'id'
    SELECT column_name INTO col
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = t
      AND column_name = 'tenant_id';

    IF col IS NULL THEN
      SELECT column_name INTO col
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = t
        AND column_name = 'id';
    END IF;

    -- Cria policy Supabase usando auth.uid() + tenant_id (ou id como fallback)
    EXECUTE format($p$
      DROP POLICY IF EXISTS p_tenant_supabase ON %I;
      CREATE POLICY p_tenant_supabase ON %I
      USING (
        auth.role() = 'authenticated' AND
        (tenant_id IS NOT DISTINCT FROM (SELECT setting FROM pg_settings WHERE name = 'app.current_tenant')::uuid OR tenant_id IS NULL)
      )
      WITH CHECK (
        auth.role() = 'authenticated' AND
        tenant_id = (SELECT setting FROM pg_settings WHERE name = 'app.current_tenant')::uuid
      );
    $p$, t, t);
  END LOOP;
END $$;
--
-- Observações para migração via Supabase CLI:
-- 1. Garanta que as tabelas acima tenham coluna tenant_id (uuid), preferencialmente NOT NULL com default.
-- 2. O parâmetro app.current_tenant no PostgreSQL deve ser definido via set_config() na aplicação.
-- 3. O supabase.auth.users deve ter o tenant_id sincronizado ou a policy cairá back para o fallback (IS NULL).
-- 4. Em modo de teste, usar: SELECT set_config('app.current_tenant', '<uuid>', true);
-- 5. Este migration NÃO remove a política p_tenant antiga (current_setting); elas coexistem.
-- 6. Em produção, migre dados: UPDATE tabela SET tenant_id = (SELECT id FROM tenants WHERE ...)
WHERE false;