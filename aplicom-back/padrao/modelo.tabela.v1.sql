-- Modelo universal de tabela de tenant (APLICOM_DADOS_V1).
-- Substitua registro_modelo pelo nome da tabela do backend do aplicativo.
-- Nenhuma regra de domínio é definida aqui: o app mantém suas próprias tabelas.

CREATE TABLE registro_modelo (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

-- Isolamento por tenant (D3, DB-003). Fail-closed: sem contexto => zero linhas.
-- FORCE submete também o dono da tabela à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['registro_modelo'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
  END LOOP;
END $$;
