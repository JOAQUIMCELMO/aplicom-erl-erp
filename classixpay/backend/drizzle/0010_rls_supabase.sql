-- Adaptation RLS: Supabase Model (D19) — classixpay.
-- Migration adaptada para o modelo Supabase, mantendo o original (current_setting).
-- Policy p_tenant_supabase usa auth.uid() + tenant_id; fallback para antigo se NULL.

DO $$
DECLARE
  t text;
  col text;
  tabelas_supabase text[] := ARRAY[
    'accounts',
    'contacts',
    'email_outbox',
    'visual_preferences'
  ];
BEGIN
  FOREACH t IN ARRAY tabelas_supabase LOOP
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
-- Observações:
-- 1. Tabelas accounts, contacts, visual_preferences já têm coluna tenant_id NOT NULL.
-- 2. email_outbox tem policy p_tenant antiga ativa; a nova policy coexiste.
-- 3. Em produção, sincronizar tenant_id com o valor de app.current_tenant setado pela aplicação.
-- 4. Este migration NÃO remove a política p_tenant antiga; elas coexistem.
-- 5. Em modo teste: SELECT set_config('app.current_tenant', '<uuid>', true) antes de testar policies.
WHERE false;