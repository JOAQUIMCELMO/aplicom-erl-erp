-- Schema de domínio do APLICOM IAVENDAI. Nenhuma regra universal reside aqui:
-- autenticação, capacidade, segredos, conectores, idempotência, auditoria e
-- medição ficam no APLICOM Core.
-- Nenhuma tabela guarda credencial fiscal/bancária/de fornecedor, token, chave
-- de API, cartão ou webhook. Nenhum binário/upload: apenas texto e centavos.

CREATE TABLE organizations (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  parent_id uuid REFERENCES organizations(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX organizations_tenant_code_uq ON organizations (tenant_id, code);
CREATE INDEX organizations_tenant_idx ON organizations (tenant_id);

CREATE TABLE branches (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  code text NOT NULL,
  name text NOT NULL,
  parent_id uuid REFERENCES branches(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX branches_tenant_code_uq ON branches (tenant_id, code);
CREATE INDEX branches_tenant_organization_idx ON branches (tenant_id, organization_id);

CREATE TABLE cost_centers (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  parent_id uuid REFERENCES cost_centers(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX cost_centers_tenant_code_uq ON cost_centers (tenant_id, code);
CREATE INDEX cost_centers_tenant_idx ON cost_centers (tenant_id);

CREATE TABLE departments (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  parent_id uuid REFERENCES departments(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX departments_tenant_code_uq ON departments (tenant_id, code);
CREATE INDEX departments_tenant_idx ON departments (tenant_id);

CREATE TABLE accounts (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  parent_id uuid REFERENCES accounts(id),
  active boolean NOT NULL DEFAULT true,
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT accounts_vigencia_chk CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE UNIQUE INDEX accounts_tenant_code_uq ON accounts (tenant_id, code);
CREATE INDEX accounts_tenant_idx ON accounts (tenant_id);
CREATE INDEX accounts_tenant_parent_idx ON accounts (tenant_id, parent_id);

CREATE TABLE account_reclassifications (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  account_id uuid NOT NULL REFERENCES accounts(id),
  old_code text NOT NULL,
  new_code text NOT NULL,
  valid_from timestamptz NOT NULL,
  valid_to timestamptz NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT account_reclassifications_vigencia_chk CHECK (valid_to >= valid_from)
);
CREATE INDEX account_reclassifications_tenant_account_idx
  ON account_reclassifications (tenant_id, account_id);

CREATE TABLE periods (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT periods_intervalo_chk CHECK (ends_at > starts_at)
);
CREATE UNIQUE INDEX periods_tenant_code_uq ON periods (tenant_id, code);
CREATE INDEX periods_tenant_idx ON periods (tenant_id);

CREATE TABLE journal_entries (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  entry_date timestamptz NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'reversed')),
  period_id uuid REFERENCES periods(id),
  total_debit_cents integer NOT NULL CHECK (total_debit_cents >= 0),
  total_credit_cents integer NOT NULL CHECK (total_credit_cents >= 0),
  reverses_entry_id uuid REFERENCES journal_entries(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX journal_entries_tenant_idx ON journal_entries (tenant_id);
CREATE INDEX journal_entries_tenant_period_idx ON journal_entries (tenant_id, period_id);

CREATE TABLE journal_lines (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  journal_entry_id uuid NOT NULL REFERENCES journal_entries(id),
  account_id uuid NOT NULL REFERENCES accounts(id),
  debit_cents integer NOT NULL CHECK (debit_cents >= 0),
  credit_cents integer NOT NULL CHECK (credit_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT journal_lines_lado_chk CHECK (
    (debit_cents > 0 AND credit_cents = 0) OR (credit_cents > 0 AND debit_cents = 0)
  )
);
CREATE INDEX journal_lines_tenant_entry_idx ON journal_lines (tenant_id, journal_entry_id);
CREATE INDEX journal_lines_tenant_account_idx ON journal_lines (tenant_id, account_id);

CREATE TABLE inventory_items (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  sku text NOT NULL,
  description text NOT NULL,
  unit_cost_cents integer NOT NULL CHECK (unit_cost_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX inventory_items_tenant_sku_uq ON inventory_items (tenant_id, sku);
CREATE INDEX inventory_items_tenant_idx ON inventory_items (tenant_id);

CREATE TABLE inventory_locations (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX inventory_locations_tenant_code_uq ON inventory_locations (tenant_id, code);
CREATE INDEX inventory_locations_tenant_idx ON inventory_locations (tenant_id);

CREATE TABLE inventory_balances (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  item_id uuid NOT NULL REFERENCES inventory_items(id),
  location_id uuid NOT NULL REFERENCES inventory_locations(id),
  quantity_on_hand integer NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX inventory_balances_tenant_item_location_uq
  ON inventory_balances (tenant_id, item_id, location_id);
CREATE INDEX inventory_balances_tenant_item_idx ON inventory_balances (tenant_id, item_id);

CREATE TABLE inventory_movements (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  item_id uuid NOT NULL REFERENCES inventory_items(id),
  location_id uuid NOT NULL REFERENCES inventory_locations(id),
  destination_location_id uuid REFERENCES inventory_locations(id),
  kind text NOT NULL CHECK (kind IN ('entry', 'exit', 'transfer')),
  quantity integer NOT NULL CHECK (quantity > 0),
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT inventory_movements_destino_chk CHECK (
    (kind = 'transfer' AND destination_location_id IS NOT NULL)
    OR (kind <> 'transfer' AND destination_location_id IS NULL)
  )
);
CREATE INDEX inventory_movements_tenant_item_idx ON inventory_movements (tenant_id, item_id);
CREATE INDEX inventory_movements_tenant_location_idx ON inventory_movements (tenant_id, location_id);

CREATE TABLE statement_lines (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  statement_date timestamptz NOT NULL,
  description text NOT NULL,
  amount_cents integer NOT NULL,
  external_reference text NOT NULL,
  reconciled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX statement_lines_tenant_idx ON statement_lines (tenant_id);

CREATE TABLE reconciliations (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  statement_line_id uuid NOT NULL REFERENCES statement_lines(id),
  journal_line_id uuid NOT NULL REFERENCES journal_lines(id),
  status text NOT NULL DEFAULT 'matched'
    CHECK (status IN ('matched', 'divergent', 'reviewed')),
  difference_cents integer NOT NULL CHECK (difference_cents >= 0),
  reviewed_by text,
  reviewed_at timestamptz,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reconciliations_tenant_statement_idx
  ON reconciliations (tenant_id, statement_line_id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  period_id uuid NOT NULL REFERENCES periods(id),
  recipient text NOT NULL,
  execution_id uuid NOT NULL,
  trace_id text NOT NULL,
  connector_version text,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX notifications_tenant_idempotency_key_uq
  ON notifications (tenant_id, idempotency_key);
CREATE INDEX notifications_tenant_period_idx ON notifications (tenant_id, period_id);

CREATE TABLE iavendai_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  type text NOT NULL,
  actor text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX iavendai_events_tenant_entity_idx
  ON iavendai_events (tenant_id, entity_type, entity_id);

-- RLS fail-closed. FORCE também submete o dono das tabelas à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'organizations', 'branches', 'cost_centers', 'departments', 'accounts',
    'account_reclassifications', 'journal_entries', 'journal_lines',
    'inventory_items', 'inventory_locations', 'inventory_balances',
    'inventory_movements', 'statement_lines', 'reconciliations', 'periods',
    'notifications', 'iavendai_events'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO iavendai_app', t
    );
  END LOOP;
END $$;

-- Lançamentos, linhas, reclassificações, movimentos, notificações e eventos são
-- append-only: nenhuma atualização ou exclusão é permitida, nem para a role
-- de runtime. Correções são feitas por novo registro com vigência/estorno.
CREATE OR REPLACE FUNCTION fn_iavendai_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_journal_entries_immutable
  BEFORE UPDATE OR DELETE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION fn_iavendai_immutable();
CREATE TRIGGER trg_journal_lines_immutable
  BEFORE UPDATE OR DELETE ON journal_lines
  FOR EACH ROW EXECUTE FUNCTION fn_iavendai_immutable();
CREATE TRIGGER trg_account_reclassifications_immutable
  BEFORE UPDATE OR DELETE ON account_reclassifications
  FOR EACH ROW EXECUTE FUNCTION fn_iavendai_immutable();
CREATE TRIGGER trg_inventory_movements_immutable
  BEFORE UPDATE OR DELETE ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION fn_iavendai_immutable();
CREATE TRIGGER trg_notifications_immutable
  BEFORE UPDATE OR DELETE ON notifications
  FOR EACH ROW EXECUTE FUNCTION fn_iavendai_immutable();
CREATE TRIGGER trg_iavendai_events_immutable
  BEFORE UPDATE OR DELETE ON iavendai_events
  FOR EACH ROW EXECUTE FUNCTION fn_iavendai_immutable();
