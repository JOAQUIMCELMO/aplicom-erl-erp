-- Schema de domínio do APLICOM CLASSIXPAY. Nenhuma regra universal reside aqui:
-- autenticação, capacidade, segredos, auditoria e medição ficam no Core.
-- Capacidades de pagamento estão a homologar (D17): nenhuma tabela registra
-- dado de cartão (PAN, CVV ou token) e nenhuma cobrança nasce como paga.

CREATE TABLE charges (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  order_reference text NOT NULL,
  idempotency_key text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL,
  due_date timestamptz NOT NULL,
  customer_email text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending_homologacao')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX charges_tenant_idempotency_key_uq
  ON charges (tenant_id, idempotency_key);
CREATE INDEX charges_tenant_status_idx ON charges (tenant_id, status);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  name text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL,
  cycle text NOT NULL CHECK (cycle IN ('weekly', 'monthly', 'yearly')),
  status text NOT NULL CHECK (status IN ('draft', 'paused', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscriptions_tenant_status_idx ON subscriptions (tenant_id, status);

CREATE TABLE subscription_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  subscription_id uuid NOT NULL REFERENCES subscriptions(id),
  type text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscription_events_tenant_subscription_idx
  ON subscription_events (tenant_id, subscription_id);

CREATE TABLE refunds (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  charge_id uuid NOT NULL REFERENCES charges(id),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  actor text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending_homologacao')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refunds_tenant_charge_idx ON refunds (tenant_id, charge_id);

CREATE TABLE statements (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  charge_id uuid NOT NULL REFERENCES charges(id),
  external_id text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL,
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX statements_tenant_external_id_uq
  ON statements (tenant_id, external_id);
CREATE INDEX statements_tenant_charge_idx ON statements (tenant_id, charge_id);

CREATE TABLE reconciliation_reviews (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  statement_id uuid NOT NULL REFERENCES statements(id),
  charge_id uuid NOT NULL REFERENCES charges(id),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reconciliation_reviews_tenant_statement_idx
  ON reconciliation_reviews (tenant_id, statement_id);

CREATE TABLE disputes (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  charge_id uuid NOT NULL REFERENCES charges(id),
  reason text NOT NULL,
  evidence text NOT NULL,
  responsible text NOT NULL,
  deadline timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX disputes_tenant_charge_idx ON disputes (tenant_id, charge_id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  charge_id uuid NOT NULL REFERENCES charges(id),
  idempotency_key text NOT NULL,
  execution_id uuid NOT NULL,
  trace_id text NOT NULL,
  connector_version text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX notifications_tenant_idempotency_key_uq
  ON notifications (tenant_id, idempotency_key);
CREATE INDEX notifications_tenant_charge_idx ON notifications (tenant_id, charge_id);

-- RLS fail-closed (D3). FORCE também submete o dono das tabelas à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'charges', 'subscriptions', 'subscription_events', 'refunds', 'statements',
    'reconciliation_reviews', 'disputes', 'notifications'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO classixpay_app', t
    );
  END LOOP;
END $$;

-- Eventos, revisões e notificações são append-only: atualizações e exclusões
-- são bloqueadas mesmo para a role de runtime. A idempotência local é
-- garantida pelos índices únicos.
CREATE OR REPLACE FUNCTION fn_classixpay_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_subscription_events_immutable
  BEFORE UPDATE OR DELETE ON subscription_events
  FOR EACH ROW EXECUTE FUNCTION fn_classixpay_immutable();

CREATE TRIGGER trg_reconciliation_reviews_immutable
  BEFORE UPDATE OR DELETE ON reconciliation_reviews
  FOR EACH ROW EXECUTE FUNCTION fn_classixpay_immutable();

CREATE TRIGGER trg_notifications_immutable
  BEFORE UPDATE OR DELETE ON notifications
  FOR EACH ROW EXECUTE FUNCTION fn_classixpay_immutable();
