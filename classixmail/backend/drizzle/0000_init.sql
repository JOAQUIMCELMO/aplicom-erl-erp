-- Schema de domínio do APLICOM CLASSIXMAIL. Nenhuma regra universal reside aqui:
-- autenticação, capacidade, segredos, auditoria e medição ficam no Core.

CREATE TABLE mailboxes (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  name text NOT NULL,
  address text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX mailboxes_tenant_address_uq ON mailboxes (tenant_id, address);

CREATE TABLE domains (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  domain text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'verified')),
  verified_by text,
  evidence text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX domains_tenant_domain_uq ON domains (tenant_id, domain);

CREATE TABLE templates (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  name text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  status text NOT NULL CHECK (status IN ('draft', 'approved')),
  approved_by text,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX templates_tenant_name_version_uq
  ON templates (tenant_id, name, version);

CREATE TABLE campaigns (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  mailbox_id uuid NOT NULL REFERENCES mailboxes(id),
  domain_id uuid NOT NULL REFERENCES domains(id),
  template_id uuid NOT NULL REFERENCES templates(id),
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('draft', 'scheduled', 'sent')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX campaigns_tenant_status_idx ON campaigns (tenant_id, status);

CREATE TABLE recipients (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  campaign_id uuid NOT NULL REFERENCES campaigns(id),
  email text NOT NULL,
  opt_out boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX recipients_tenant_campaign_email_uq
  ON recipients (tenant_id, campaign_id, email);
CREATE INDEX recipients_tenant_campaign_idx ON recipients (tenant_id, campaign_id);

CREATE TABLE sends (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  campaign_id uuid NOT NULL REFERENCES campaigns(id),
  recipient_id uuid NOT NULL REFERENCES recipients(id),
  idempotency_key text NOT NULL,
  execution_id uuid NOT NULL,
  trace_id text NOT NULL,
  connector_version text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sends_tenant_idempotency_key_uq
  ON sends (tenant_id, idempotency_key);
CREATE INDEX sends_tenant_campaign_idx ON sends (tenant_id, campaign_id);

-- RLS fail-closed (D3). FORCE também submete o dono das tabelas à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'mailboxes', 'domains', 'templates', 'campaigns', 'recipients', 'sends'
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

-- sends é append-only: atualizações e exclusões são bloqueadas mesmo para a
-- role de runtime. A idempotência local é garantida pelo índice único.
CREATE OR REPLACE FUNCTION fn_classixmail_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_sends_immutable
  BEFORE UPDATE OR DELETE ON sends
  FOR EACH ROW EXECUTE FUNCTION fn_classixmail_immutable();
