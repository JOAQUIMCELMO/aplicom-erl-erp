-- Schema de domínio do APLICOM CLASSIXPRESTO. Nenhuma regra universal reside aqui:
-- autenticação, capacidade, segredos, auditoria e medição ficam no Core.
-- Capacidades fiscal.document_process e payment.refund estão a homologar (D17):
-- nenhuma tabela registra credencial fiscal, token bancário ou dado de cartão,
-- nenhuma API externa é acionada e nenhuma execução é gravada. O único envio
-- real é email.send, registrado em notifications com execution_id e trace_id.

CREATE TABLE policies (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  category text NOT NULL,
  cost_center text,
  max_auto_approve_cents integer NOT NULL,
  first_approver text NOT NULL,
  second_approver text NOT NULL,
  second_threshold_cents integer NOT NULL,
  recipient_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX policies_tenant_category_cost_center_uq
  ON policies (tenant_id, category, cost_center);
CREATE INDEX policies_tenant_idx ON policies (tenant_id);

CREATE TABLE expenses (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  description text NOT NULL,
  amount_cents integer NOT NULL,
  currency text NOT NULL,
  category text NOT NULL,
  cost_center text NOT NULL,
  spent_at timestamptz NOT NULL,
  receipt_key text NOT NULL,
  advance_id uuid,
  status text NOT NULL CHECK (status IN ('draft', 'pending_approval', 'approved', 'rejected')),
  required_approver text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX expenses_tenant_receipt_key_uq ON expenses (tenant_id, receipt_key);
CREATE INDEX expenses_tenant_idx ON expenses (tenant_id);

CREATE TABLE approvals (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  expense_id uuid NOT NULL REFERENCES expenses(id),
  actor text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  parecer text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX approvals_tenant_expense_idx ON approvals (tenant_id, expense_id);

CREATE TABLE advances (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  collaborator_key text NOT NULL,
  amount_cents integer NOT NULL,
  balance_cents integer NOT NULL,
  currency text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX advances_tenant_idx ON advances (tenant_id);

CREATE TABLE closings (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  period text NOT NULL,
  closes_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'closed')),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX closings_tenant_period_uq ON closings (tenant_id, period);

CREATE TABLE closing_exceptions (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  closing_id uuid NOT NULL REFERENCES closings(id),
  justification text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX closing_exceptions_tenant_closing_idx
  ON closing_exceptions (tenant_id, closing_id);

CREATE TABLE accounting_batches (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  period text NOT NULL,
  total_cents integer NOT NULL,
  count integer NOT NULL,
  lines jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX accounting_batches_tenant_period_idx
  ON accounting_batches (tenant_id, period);

CREATE TABLE expense_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  expense_id uuid NOT NULL REFERENCES expenses(id),
  type text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX expense_events_tenant_expense_idx ON expense_events (tenant_id, expense_id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  expense_id uuid NOT NULL REFERENCES expenses(id),
  email text NOT NULL,
  execution_id uuid NOT NULL,
  trace_id text NOT NULL,
  connector_version text,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX notifications_tenant_idempotency_key_uq
  ON notifications (tenant_id, idempotency_key);
CREATE INDEX notifications_tenant_expense_idx ON notifications (tenant_id, expense_id);

-- RLS fail-closed (D3). FORCE também submete o dono das tabelas à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'policies', 'expenses', 'approvals', 'advances', 'closings',
    'closing_exceptions', 'accounting_batches', 'expense_events', 'notifications'
  ] LOOP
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

-- Decisões, exceções, lotes, eventos e notificações são append-only: nenhuma
-- atualização ou exclusão é permitida, nem para a role de runtime.
CREATE OR REPLACE FUNCTION fn_classixpresto_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_approvals_immutable
  BEFORE UPDATE OR DELETE ON approvals
  FOR EACH ROW EXECUTE FUNCTION fn_classixpresto_immutable();

CREATE TRIGGER trg_closing_exceptions_immutable
  BEFORE UPDATE OR DELETE ON closing_exceptions
  FOR EACH ROW EXECUTE FUNCTION fn_classixpresto_immutable();

CREATE TRIGGER trg_accounting_batches_immutable
  BEFORE UPDATE OR DELETE ON accounting_batches
  FOR EACH ROW EXECUTE FUNCTION fn_classixpresto_immutable();

CREATE TRIGGER trg_expense_events_immutable
  BEFORE UPDATE OR DELETE ON expense_events
  FOR EACH ROW EXECUTE FUNCTION fn_classixpresto_immutable();

CREATE TRIGGER trg_notifications_immutable
  BEFORE UPDATE OR DELETE ON notifications
  FOR EACH ROW EXECUTE FUNCTION fn_classixpresto_immutable();
