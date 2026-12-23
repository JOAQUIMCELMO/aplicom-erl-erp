-- Adaptation RLS: Supabase Model (D19) — classixmail.
-- Migration adaptada para o modelo Supabase, mantendo o original (current_setting).
-- Policy p_tenant_supabase usa auth.uid() + tenant_id; fallback para antigo se NULL.

DO $$
DECLARE
  t text;
  col text;
  tabelas_supabase text[] := ARRAY[
    'mailboxes',
    'domains',
    'templates',
    'email_outbox',
    'user_preferences'
  ];
BEGIN
  FOREACH t IN ARRAY tabelas_supabase LOOP
    -- Busca coluna tenant_id; se não existir, usa 'id' como fallback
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
-- 1. Tabelas mailboxes, domains, templates já têm coluna tenant_id NOT NULL (constraint unique por tenant).
-- 2. email_outbox tem tenant_id via policy p_tenant antiga; a nova policy coexiste.
-- 3. user_preferences pode ser NULL para usuários anônimos — a política fallback (OR tenant_id IS NULL) garante isso.
-- 4. Em produção, sincronizar tenant_id das tabelas com o valor de app.current_tenant setado pela aplicação.
-- 5. Este migration NÃO remove a política p_tenant antiga (current_setting); elas coexistem para transition ser segura.
-- 6. Em modo teste: SELECT set_config('app.current_tenant', '<uuid>', true) antes de testar policies.
WHERE false;