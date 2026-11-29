-- Schema de domínio do APLICOM OFICINA. Nenhuma regra universal reside aqui:
-- autenticação, capacidade, segredos, auditoria e medição ficam no Core.
-- Regra de placa (resolução Mercosul): formato LLLNLNN, fundo branco/faixa
-- azul/QR Code. Na conversão, somente o 2º número vira letra pela tabela
-- 0→A, 1→B, ..., 9→J (ABC1234 → ABC1C34). A placa anterior permanece no
-- cadastro e a busca aceita as duas formas. Letras A–J na 5ª posição indicam
-- placa convertida; K–Z são combinações nativas, sem origem cinza.
-- Nenhuma tabela guarda credencial de placa/frota/fornecedor, token fiscal,
-- token bancário, chave de API, cartão ou webhook. Nenhuma imagem em banco:
-- inspeções registram somente photo_keys (referências externas opacas).

CREATE TABLE vehicles (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  make text NOT NULL,
  model text NOT NULL,
  model_year integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vehicles_tenant_idx ON vehicles (tenant_id);

CREATE TABLE plate_history (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  vehicle_id uuid NOT NULL REFERENCES vehicles(id),
  plate text NOT NULL,
  origin_plate text,
  conversion_rule text,
  converted_at timestamptz,
  actor text,
  valid_from timestamptz NOT NULL,
  valid_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT plate_history_formato_chk CHECK (
    plate ~ '^[A-Z]{3}[0-9]{4}$' OR plate ~ '^[A-Z]{3}[0-9][A-Z][0-9]{2}$'
  ),
  CONSTRAINT plate_history_vigencia_chk CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
-- Uma placa nunca é reaproveitada dentro do tenant, nem após baixa/encerramento.
CREATE UNIQUE INDEX plate_history_tenant_plate_uq ON plate_history (tenant_id, plate);
CREATE INDEX plate_history_tenant_vehicle_idx ON plate_history (tenant_id, vehicle_id);

CREATE TABLE parts (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  sku text NOT NULL,
  description text NOT NULL,
  unit_cost_cents integer NOT NULL CHECK (unit_cost_cents >= 0),
  quantity_on_hand integer NOT NULL CHECK (quantity_on_hand >= 0),
  min_quantity integer CHECK (min_quantity >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX parts_tenant_sku_uq ON parts (tenant_id, sku);
CREATE INDEX parts_tenant_idx ON parts (tenant_id);

CREATE TABLE bays (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX bays_tenant_code_uq ON bays (tenant_id, code);
CREATE INDEX bays_tenant_idx ON bays (tenant_id);

CREATE TABLE service_orders (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  vehicle_id uuid NOT NULL REFERENCES vehicles(id),
  plate_history_id uuid REFERENCES plate_history(id),
  plate text NOT NULL,
  diagnostic text NOT NULL,
  entry_at timestamptz NOT NULL,
  customer_email text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'in_progress', 'ready', 'closed')),
  accounting_metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE INDEX service_orders_tenant_idx ON service_orders (tenant_id);
CREATE INDEX service_orders_tenant_vehicle_idx ON service_orders (tenant_id, vehicle_id);

CREATE TABLE budgets (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  service_order_id uuid NOT NULL REFERENCES service_orders(id),
  total_cents integer NOT NULL CHECK (total_cents >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved')),
  approval_record text,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX budgets_tenant_service_order_uq ON budgets (tenant_id, service_order_id);
CREATE INDEX budgets_tenant_idx ON budgets (tenant_id);

CREATE TABLE budget_approvals (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  budget_id uuid NOT NULL REFERENCES budgets(id),
  actor text NOT NULL,
  approval_record text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX budget_approvals_tenant_budget_idx ON budget_approvals (tenant_id, budget_id);

CREATE TABLE service_order_items (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  service_order_id uuid NOT NULL REFERENCES service_orders(id),
  kind text NOT NULL CHECK (kind IN ('part', 'labor')),
  part_id uuid REFERENCES parts(id),
  description text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_cents integer NOT NULL CHECK (unit_price_cents >= 0),
  total_cents integer NOT NULL CHECK (total_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX service_order_items_tenant_order_idx
  ON service_order_items (tenant_id, service_order_id);

CREATE TABLE appointments (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  service_order_id uuid NOT NULL REFERENCES service_orders(id),
  bay_id uuid NOT NULL REFERENCES bays(id),
  team text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT appointments_intervalo_chk CHECK (ends_at > starts_at)
);
CREATE INDEX appointments_tenant_bay_interval_idx
  ON appointments (tenant_id, bay_id, starts_at, ends_at);
CREATE INDEX appointments_tenant_order_idx ON appointments (tenant_id, service_order_id);

CREATE TABLE inspections (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  service_order_id uuid NOT NULL REFERENCES service_orders(id),
  phase text NOT NULL CHECK (phase IN ('entry', 'exit')),
  checklist jsonb NOT NULL,
  photo_keys jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inspections_tenant_order_idx ON inspections (tenant_id, service_order_id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  service_order_id uuid NOT NULL REFERENCES service_orders(id),
  email text NOT NULL,
  execution_id uuid NOT NULL,
  trace_id text NOT NULL,
  connector_version text,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX notifications_tenant_idempotency_key_uq
  ON notifications (tenant_id, idempotency_key);
CREATE INDEX notifications_tenant_order_idx ON notifications (tenant_id, service_order_id);

CREATE TABLE service_order_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  service_order_id uuid NOT NULL REFERENCES service_orders(id),
  type text NOT NULL,
  actor text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX service_order_events_tenant_order_idx
  ON service_order_events (tenant_id, service_order_id);

-- RLS fail-closed. FORCE também submete o dono das tabelas à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'vehicles', 'plate_history', 'parts', 'bays', 'service_orders',
    'budgets', 'budget_approvals', 'service_order_items', 'appointments',
    'inspections', 'notifications', 'service_order_events'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO oficina_app', t
    );
  END LOOP;
END $$;

-- Aprovação, inspeção, notificação e eventos são append-only: nenhuma
-- atualização ou exclusão é permitida, nem para a role de runtime.
CREATE OR REPLACE FUNCTION fn_oficina_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_budget_approvals_immutable
  BEFORE UPDATE OR DELETE ON budget_approvals
  FOR EACH ROW EXECUTE FUNCTION fn_oficina_immutable();

CREATE TRIGGER trg_inspections_immutable
  BEFORE UPDATE OR DELETE ON inspections
  FOR EACH ROW EXECUTE FUNCTION fn_oficina_immutable();

CREATE TRIGGER trg_notifications_immutable
  BEFORE UPDATE OR DELETE ON notifications
  FOR EACH ROW EXECUTE FUNCTION fn_oficina_immutable();

CREATE TRIGGER trg_service_order_events_immutable
  BEFORE UPDATE OR DELETE ON service_order_events
  FOR EACH ROW EXECUTE FUNCTION fn_oficina_immutable();
