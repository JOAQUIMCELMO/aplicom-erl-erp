-- COLOR STUDIO: preferência visual persistida no aplicativo consumidor.
-- Nenhum estado entra no Vision ou no Core; tenant_id vem sempre do token.
CREATE TABLE visual_preferences (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  escopo text NOT NULL CHECK (escopo IN ('aplicativo', 'empresa', 'usuario')),
  app_id text NOT NULL,
  subject_id uuid NOT NULL,
  chave text NOT NULL CHECK (chave IN ('ambiente', 'modo')),
  valor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX visual_preferences_tenant_scope_subject_key_uq
  ON visual_preferences (tenant_id, escopo, subject_id, chave);

-- RLS fail-closed no mesmo padrão das demais tabelas de domínio.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['visual_preferences'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO classixpresto_app', t
    );
  END LOOP;
END $$;
