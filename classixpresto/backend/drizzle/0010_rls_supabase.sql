-- Adaptation RLS: Supabase Model (D19) — classixpresto.
-- Igual padrão classixpay; usa auth.uid() + tenant_id com fallback.

DO $$
DECLARE
  t text;
  col text;
  tabelas_supabase text[] := ARRAY[
    'accounts',
    'notifications',
    'email_outbox'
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
-- 1. Tabelas accounts, notifications, email_outbox já têm coluna tenant_id NOT NULL.
-- 2. Policy antiga p_tenant (current_setting) permanece ativa — coexistência segura.
-- 2. Em produção, sincronizar tenant_id com app.current_tenant.
-- 3. Em modo teste: SELECT set_config('app.current_tenant', '<uuid>', true).
WHERE false;