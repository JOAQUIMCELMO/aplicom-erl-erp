-- APLICOM ERLy — esquema inicial (APLICOM_DADOS_V1).
-- Agente conversacional do ecossistema: manual oficial, prompts, contexto,
-- avaliação, moderação local, preferências e LGPD. Sem provedor de IA.

CREATE TABLE IF NOT EXISTS erly_conversations (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'aberta',
  retention_days integer NOT NULL DEFAULT 30,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS erly_conversations_tenant_subject_idx
  ON erly_conversations (tenant_id, subject_id);

CREATE TABLE IF NOT EXISTS erly_prompt_templates (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  version integer NOT NULL,
  body text NOT NULL,
  variables jsonb NOT NULL,
  status text NOT NULL DEFAULT 'rascunho',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS erly_templates_tenant_code_version_uq
  ON erly_prompt_templates (tenant_id, code, version);

CREATE TABLE IF NOT EXISTS erly_context_documents (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  title text NOT NULL,
  excerpt text NOT NULL,
  origin text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS erly_context_documents_tenant_idx
  ON erly_context_documents (tenant_id);

CREATE TABLE IF NOT EXISTS erly_context_selections (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES erly_conversations (id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES erly_context_documents (id) ON DELETE CASCADE,
  origin text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS erly_context_selections_tenant_conversation_idx
  ON erly_context_selections (tenant_id, conversation_id);

CREATE TABLE IF NOT EXISTS erly_messages (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES erly_conversations (id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  origin text NOT NULL DEFAULT 'consulta_oficial',
  template_id uuid,
  template_version integer,
  moderation text NOT NULL DEFAULT 'aprovado',
  execution_id text,
  trace_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS erly_messages_tenant_conversation_idx
  ON erly_messages (tenant_id, conversation_id);

CREATE TABLE IF NOT EXISTS erly_evaluations (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  message_id uuid NOT NULL REFERENCES erly_messages (id) ON DELETE CASCADE,
  score smallint NOT NULL,
  correction text NOT NULL DEFAULT '',
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS erly_evaluations_tenant_message_uq
  ON erly_evaluations (tenant_id, message_id);

CREATE TABLE IF NOT EXISTS erly_preferences (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  key text NOT NULL,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS erly_preferences_tenant_subject_key_uq
  ON erly_preferences (tenant_id, subject_id, key);

CREATE TABLE IF NOT EXISTS erly_privacy_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  kind text NOT NULL,
  details jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS erly_notifications (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES erly_conversations (id) ON DELETE CASCADE,
  recipient text NOT NULL,
  subject text NOT NULL,
  execution_id text NOT NULL,
  idempotency_key text NOT NULL,
  trace_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS erly_notifications_tenant_idempotency_uq
  ON erly_notifications (tenant_id, idempotency_key);

-- Isolamento por tenant (D3, DB-003). Fail-closed: sem contexto => zero linhas.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'erly_conversations', 'erly_prompt_templates', 'erly_context_documents',
    'erly_context_selections', 'erly_messages', 'erly_evaluations',
    'erly_preferences', 'erly_privacy_events', 'erly_notifications'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I TO erly_app', t);
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA public TO erly_app;
