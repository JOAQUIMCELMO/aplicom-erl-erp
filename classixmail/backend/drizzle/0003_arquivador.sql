-- Arquivador multi-conta do CLASSIXMAIL.
-- A cópia fiel e os anexos são imutáveis; etiqueta e classificação vivem em
-- message_annotations para permitir ajuste manual sem alterar o original.
-- Nenhuma credencial de conta fica aqui: apenas a referência ao Core.

CREATE TABLE email_accounts (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  provider text NOT NULL,
  provider_display_name text NOT NULL,
  external_account_ref text NOT NULL,
  secret_ref text NOT NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'revoked')),
  last_sync_cursor text,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_accounts_provider_check
    CHECK (provider ~ '^[a-z][a-z0-9_-]{1,31}$')
);
CREATE UNIQUE INDEX email_accounts_tenant_provider_ref_uq
  ON email_accounts (tenant_id, provider, external_account_ref);

CREATE TABLE classifications (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('fabrica', 'pessoa', 'diversos')),
  nome_curto text NOT NULL CHECK (char_length(nome_curto) BETWEEN 2 AND 24),
  nome_exibicao text NOT NULL,
  regras jsonb NOT NULL DEFAULT '{}'::jsonb,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX classifications_tenant_nome_curto_uq
  ON classifications (tenant_id, lower(nome_curto));

CREATE TABLE archived_messages (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  account_id uuid NOT NULL REFERENCES email_accounts(id),
  provider text NOT NULL,
  provider_display_name text NOT NULL,
  external_message_id text NOT NULL,
  raw_message bytea NOT NULL,
  raw_sha256 text NOT NULL CHECK (raw_sha256 ~ '^[0-9a-f]{64}$'),
  subject text NOT NULL DEFAULT '',
  from_address text NOT NULL DEFAULT '',
  from_name text,
  to_addresses jsonb NOT NULL DEFAULT '[]'::jsonb,
  cc_addresses jsonb NOT NULL DEFAULT '[]'::jsonb,
  sent_at timestamptz,
  received_at timestamptz,
  body_text text,
  body_html text,
  headers jsonb NOT NULL DEFAULT '{}'::jsonb,
  has_attachments boolean NOT NULL DEFAULT false,
  attachment_count integer NOT NULL DEFAULT 0 CHECK (attachment_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX archived_messages_tenant_account_external_uq
  ON archived_messages (tenant_id, account_id, external_message_id);
CREATE INDEX archived_messages_tenant_provider_idx
  ON archived_messages (tenant_id, provider);
CREATE INDEX archived_messages_tenant_sha_idx
  ON archived_messages (tenant_id, raw_sha256);
CREATE INDEX archived_messages_tenant_created_idx
  ON archived_messages (tenant_id, created_at DESC);

CREATE TABLE attachments (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  message_id uuid NOT NULL REFERENCES archived_messages(id),
  filename text NOT NULL,
  content_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes >= 0),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  content bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX attachments_tenant_message_idx ON attachments (tenant_id, message_id);

CREATE TABLE message_annotations (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  message_id uuid NOT NULL UNIQUE REFERENCES archived_messages(id),
  classification_id uuid REFERENCES classifications(id),
  etiqueta text NOT NULL CHECK (char_length(etiqueta) BETWEEN 2 AND 24),
  etiqueta_manual boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX message_annotations_tenant_etiqueta_idx
  ON message_annotations (tenant_id, etiqueta);
CREATE INDEX message_annotations_tenant_classification_idx
  ON message_annotations (tenant_id, classification_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'email_accounts', 'classifications', 'archived_messages',
    'attachments', 'message_annotations'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO classixmail_app', t
    );
  END LOOP;
END $$;

-- A cópia fiel e os anexos nunca são reescritos. A etiqueta e a classificação
-- ficam em message_annotations, que é mutável por desenho.
CREATE TRIGGER trg_archived_messages_immutable
  BEFORE UPDATE OR DELETE ON archived_messages
  FOR EACH ROW EXECUTE FUNCTION fn_classixmail_immutable();
CREATE TRIGGER trg_attachments_immutable
  BEFORE UPDATE OR DELETE ON attachments
  FOR EACH ROW EXECUTE FUNCTION fn_classixmail_immutable();
