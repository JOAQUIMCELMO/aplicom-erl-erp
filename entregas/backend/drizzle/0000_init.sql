-- Schema de domínio da APLICOM ENTREGAS. Nenhuma regra universal reside aqui:
-- identidade, capacidade, segredos, conectores, idempotência, auditoria e medição
-- ficam no APLICOM Core. Nenhuma tabela guarda token de transportadora, chave de
-- API, URL de webhook, binário ou credencial de rastreio: apenas referências
-- opacas e metadados locais.

CREATE TABLE zones (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  cep_prefix text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX zones_tenant_code_uq ON zones (tenant_id, code);
CREATE INDEX zones_tenant_prefix_idx ON zones (tenant_id, cep_prefix);

CREATE TABLE delivery_options (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  description text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX delivery_options_tenant_code_uq ON delivery_options (tenant_id, code);
CREATE INDEX delivery_options_tenant_idx ON delivery_options (tenant_id);

CREATE TABLE vehicles (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  plate text NOT NULL,
  original_plate text NOT NULL,
  plate_rule text,
  model text,
  capacity_kg integer NOT NULL CHECK (capacity_kg > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX vehicles_tenant_code_uq ON vehicles (tenant_id, code);
CREATE UNIQUE INDEX vehicles_tenant_plate_uq ON vehicles (tenant_id, plate);
CREATE INDEX vehicles_tenant_active_idx ON vehicles (tenant_id, active);

CREATE TABLE drivers (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX drivers_tenant_code_uq ON drivers (tenant_id, code);
CREATE INDEX drivers_tenant_active_idx ON drivers (tenant_id, active);

CREATE TABLE routes (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  vehicle_id uuid NOT NULL REFERENCES vehicles(id),
  driver_id uuid NOT NULL REFERENCES drivers(id),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'in_progress', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT routes_janela_chk CHECK (ends_at > starts_at)
);
CREATE UNIQUE INDEX routes_tenant_code_uq ON routes (tenant_id, code);
CREATE INDEX routes_tenant_vehicle_window_idx ON routes (tenant_id, vehicle_id, starts_at, ends_at);
CREATE INDEX routes_tenant_driver_window_idx ON routes (tenant_id, driver_id, starts_at, ends_at);
CREATE INDEX routes_tenant_status_idx ON routes (tenant_id, status);

CREATE TABLE deliveries (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  delivery_number text NOT NULL,
  idempotency_key text NOT NULL,
  reference text,
  zone_id uuid NOT NULL REFERENCES zones(id),
  delivery_option_id uuid NOT NULL REFERENCES delivery_options(id),
  recipient_name text NOT NULL,
  address text NOT NULL,
  cep text NOT NULL,
  scheduled_from timestamptz NOT NULL,
  scheduled_to timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'assigned', 'in_transit', 'delivered', 'failed', 'cancelled')),
  route_id uuid,
  position integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT deliveries_janela_chk CHECK (scheduled_to >= scheduled_from),
  CONSTRAINT deliveries_posicao_chk CHECK (position IS NULL OR position > 0)
);
CREATE UNIQUE INDEX deliveries_tenant_idempotency_key_uq ON deliveries (tenant_id, idempotency_key);
CREATE UNIQUE INDEX deliveries_tenant_number_uq ON deliveries (tenant_id, delivery_number);
CREATE UNIQUE INDEX deliveries_tenant_route_position_uq ON deliveries (tenant_id, route_id, position);
CREATE INDEX deliveries_tenant_status_idx ON deliveries (tenant_id, status);
CREATE INDEX deliveries_tenant_created_idx ON deliveries (tenant_id, created_at);

CREATE TABLE checkpoints (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  delivery_id uuid NOT NULL REFERENCES deliveries(id),
  status text NOT NULL,
  note text,
  actor text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX checkpoints_tenant_delivery_idx ON checkpoints (tenant_id, delivery_id);

CREATE TABLE proofs (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  delivery_id uuid NOT NULL REFERENCES deliveries(id),
  recipient_name text NOT NULL,
  note text,
  reference text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX proofs_tenant_delivery_uq ON proofs (tenant_id, delivery_id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  delivery_id uuid NOT NULL REFERENCES deliveries(id),
  recipient text NOT NULL,
  execution_id uuid NOT NULL,
  trace_id text NOT NULL,
  connector_version text,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX notifications_tenant_idempotency_key_uq
  ON notifications (tenant_id, idempotency_key);
CREATE INDEX notifications_tenant_delivery_idx ON notifications (tenant_id, delivery_id);

CREATE TABLE entregas_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  type text NOT NULL,
  actor text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entregas_events_tenant_entity_idx
  ON entregas_events (tenant_id, entity_type, entity_id);

-- RLS fail-closed. FORCE também submete o dono das tabelas à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'zones', 'delivery_options', 'vehicles', 'drivers', 'routes', 'deliveries',
    'checkpoints', 'proofs', 'notifications', 'entregas_events'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO entregas_app', t);
  END LOOP;
END $$;

-- Checkpoints, comprovantes, notificações e eventos são append-only; rotas e
-- entregas transitam de status sem apagar histórico.
CREATE OR REPLACE FUNCTION fn_entregas_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_checkpoints_immutable
  BEFORE UPDATE OR DELETE ON checkpoints
  FOR EACH ROW EXECUTE FUNCTION fn_entregas_immutable();
CREATE TRIGGER trg_proofs_immutable
  BEFORE UPDATE OR DELETE ON proofs
  FOR EACH ROW EXECUTE FUNCTION fn_entregas_immutable();
CREATE TRIGGER trg_notifications_immutable
  BEFORE UPDATE OR DELETE ON notifications
  FOR EACH ROW EXECUTE FUNCTION fn_entregas_immutable();
CREATE TRIGGER trg_entregas_events_immutable
  BEFORE UPDATE OR DELETE ON entregas_events
  FOR EACH ROW EXECUTE FUNCTION fn_entregas_immutable();
