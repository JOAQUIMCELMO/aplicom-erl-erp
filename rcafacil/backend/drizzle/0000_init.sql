-- Schema de domínio do APLICOM RCAFácil. Nenhuma regra universal reside aqui:
-- autenticação, capacidades, segredos, auditoria e medição ficam no Core.

CREATE TABLE contacts (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('person', 'organization')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX contacts_tenant_email_uq ON contacts (tenant_id, email);

CREATE TABLE opportunities (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  contact_id uuid NOT NULL REFERENCES contacts(id),
  title text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents >= 0),
  stage text NOT NULL,
  probability integer NOT NULL CHECK (probability BETWEEN 0 AND 100),
  owner_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX opportunities_tenant_stage_idx ON opportunities (tenant_id, stage);

CREATE TABLE stage_history (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  opportunity_id uuid NOT NULL REFERENCES opportunities(id),
  from_stage text,
  to_stage text NOT NULL,
  actor text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stage_history_tenant_opportunity_idx
  ON stage_history (tenant_id, opportunity_id);

CREATE TABLE activities (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  opportunity_id uuid NOT NULL REFERENCES opportunities(id),
  kind text NOT NULL CHECK (kind IN ('call', 'meeting', 'task')),
  description text NOT NULL,
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activities_tenant_opportunity_idx
  ON activities (tenant_id, opportunity_id);

CREATE TABLE proposals (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  opportunity_id uuid NOT NULL REFERENCES opportunities(id),
  version integer NOT NULL CHECK (version > 0),
  status text NOT NULL CHECK (
    status IN ('draft', 'pending_approval', 'approved', 'rejected', 'sent')
  ),
  content text NOT NULL,
  approved_by text,
  approved_at timestamptz,
  sent_execution_id uuid,
  sent_trace_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX proposals_tenant_opportunity_version_uq
  ON proposals (tenant_id, opportunity_id, version);

CREATE TABLE goals (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  owner_id text NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  target_cents bigint NOT NULL CHECK (target_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_end >= period_start)
);

CREATE TABLE commissions (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  proposal_id uuid NOT NULL REFERENCES proposals(id),
  opportunity_id uuid NOT NULL REFERENCES opportunities(id),
  owner_id text NOT NULL,
  rate_bps integer NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  amount_cents bigint NOT NULL CHECK (amount_cents >= 0),
  status text NOT NULL CHECK (status IN ('pending', 'approved')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX commissions_tenant_proposal_uq
  ON commissions (tenant_id, proposal_id);

-- RLS fail-closed (D3). FORCE também submete o dono das tabelas à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'contacts', 'opportunities', 'stage_history', 'activities',
    'proposals', 'goals', 'commissions'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO rca_app', t
    );
  END LOOP;
END $$;

-- stage_history e commissions são append-only no domínio: atualizações e
-- exclusões são bloqueadas mesmo para a role de runtime.
CREATE OR REPLACE FUNCTION fn_rca_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_stage_history_immutable
  BEFORE UPDATE OR DELETE ON stage_history
  FOR EACH ROW EXECUTE FUNCTION fn_rca_immutable();

CREATE TRIGGER trg_commissions_immutable
  BEFORE UPDATE OR DELETE ON commissions
  FOR EACH ROW EXECUTE FUNCTION fn_rca_immutable();
