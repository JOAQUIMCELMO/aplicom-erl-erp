-- Schema de domínio do APLICOM CLASSIXQUESTY. Nenhuma regra universal reside aqui:
-- autenticação, capacidade, segredos, auditoria e medição ficam no Core.
-- Capacidades survey.create e notification.push estão a homologar (D17): nenhuma
-- tabela registra credencial de provedor, nenhum serviço externo é acionado e
-- nenhum lembrete é enviado. O único envio real é email.send, registrado em
-- invitations com execution_id e trace_id devolvidos pelo Core.

CREATE TABLE forms (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  title text NOT NULL,
  description text,
  status text NOT NULL CHECK (status IN ('draft', 'published', 'closed')),
  anonymous boolean NOT NULL,
  consent_required boolean NOT NULL,
  closes_at timestamptz NOT NULL,
  version integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX forms_tenant_idx ON forms (tenant_id);

CREATE TABLE form_versions (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  form_id uuid NOT NULL REFERENCES forms(id),
  version integer NOT NULL,
  definition jsonb NOT NULL,
  published_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX form_versions_tenant_form_version_uq
  ON form_versions (tenant_id, form_id, version);

CREATE TABLE questions (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  form_id uuid NOT NULL REFERENCES forms(id),
  version integer NOT NULL,
  key text NOT NULL,
  label text NOT NULL,
  type text NOT NULL CHECK (type IN ('text', 'single_choice', 'multiple_choice', 'scale')),
  required boolean NOT NULL,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  position integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX questions_tenant_form_version_key_uq
  ON questions (tenant_id, form_id, version, key);
CREATE INDEX questions_tenant_form_idx ON questions (tenant_id, form_id);

CREATE TABLE invitations (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  form_id uuid NOT NULL REFERENCES forms(id),
  email text NOT NULL,
  participant_key text NOT NULL,
  idempotency_key text NOT NULL,
  execution_id uuid NOT NULL,
  trace_id text NOT NULL,
  connector_version text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX invitations_tenant_idempotency_key_uq
  ON invitations (tenant_id, idempotency_key);
CREATE INDEX invitations_tenant_form_idx ON invitations (tenant_id, form_id);

CREATE TABLE responses (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  form_id uuid NOT NULL REFERENCES forms(id),
  participant_key text NOT NULL,
  anonymous boolean NOT NULL,
  consent boolean NOT NULL,
  answers jsonb NOT NULL,
  origin text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX responses_tenant_form_participant_uq
  ON responses (tenant_id, form_id, participant_key);
CREATE INDEX responses_tenant_form_idx ON responses (tenant_id, form_id);

CREATE TABLE form_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  form_id uuid NOT NULL REFERENCES forms(id),
  type text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX form_events_tenant_form_idx ON form_events (tenant_id, form_id);

-- response_id é apenas referência lógica: eventos são append-only e devem
-- sobreviver à exclusão LGPD da resposta.
CREATE TABLE response_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  response_id uuid NOT NULL,
  type text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX response_events_tenant_response_idx
  ON response_events (tenant_id, response_id);

-- RLS fail-closed (D3). FORCE também submete o dono das tabelas à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'forms', 'form_versions', 'questions', 'invitations', 'responses',
    'form_events', 'response_events'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO classixquesty_app', t
    );
  END LOOP;
END $$;

-- Snapshot, convites e eventos são append-only: atualizações e exclusões são
-- bloqueadas mesmo para a role de runtime.
CREATE OR REPLACE FUNCTION fn_classixquesty_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_form_versions_immutable
  BEFORE UPDATE OR DELETE ON form_versions
  FOR EACH ROW EXECUTE FUNCTION fn_classixquesty_immutable();

CREATE TRIGGER trg_invitations_immutable
  BEFORE UPDATE OR DELETE ON invitations
  FOR EACH ROW EXECUTE FUNCTION fn_classixquesty_immutable();

CREATE TRIGGER trg_form_events_immutable
  BEFORE UPDATE OR DELETE ON form_events
  FOR EACH ROW EXECUTE FUNCTION fn_classixquesty_immutable();

CREATE TRIGGER trg_response_events_immutable
  BEFORE UPDATE OR DELETE ON response_events
  FOR EACH ROW EXECUTE FUNCTION fn_classixquesty_immutable();
