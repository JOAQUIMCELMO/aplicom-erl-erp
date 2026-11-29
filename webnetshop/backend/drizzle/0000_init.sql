-- Schema de domínio da WEBNETSHOP. Nenhuma regra universal reside aqui:
-- identidade, capacidade, segredos, conectores, idempotência, auditoria e medição
-- ficam no APLICOM Core. Nenhuma tabela guarda token, chave de cartão, senha, URL
-- de gateway/transportadora ou webhook. Nenhum binário/upload: texto e centavos.

CREATE TABLE categories (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  parent_id uuid REFERENCES categories(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX categories_tenant_code_uq ON categories (tenant_id, code);
CREATE INDEX categories_tenant_parent_idx ON categories (tenant_id, parent_id);

CREATE TABLE products (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  category_id uuid REFERENCES categories(id),
  description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX products_tenant_code_uq ON products (tenant_id, code);
CREATE INDEX products_tenant_status_idx ON products (tenant_id, status);

CREATE TABLE variants (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  product_id uuid NOT NULL REFERENCES products(id),
  sku text NOT NULL,
  description text,
  stock_on_hand integer NOT NULL DEFAULT 0 CHECK (stock_on_hand >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX variants_tenant_sku_uq ON variants (tenant_id, sku);
CREATE INDEX variants_tenant_product_idx ON variants (tenant_id, product_id);

CREATE TABLE prices (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  variant_id uuid NOT NULL REFERENCES variants(id),
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT prices_vigencia_chk CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE INDEX prices_tenant_variant_idx ON prices (tenant_id, variant_id);

CREATE TABLE shipping_options (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  code text NOT NULL,
  description text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX shipping_options_tenant_code_uq ON shipping_options (tenant_id, code);
CREATE INDEX shipping_options_tenant_idx ON shipping_options (tenant_id);

CREATE TABLE carts (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  session_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX carts_tenant_session_uq ON carts (tenant_id, session_id);
CREATE INDEX carts_tenant_idx ON carts (tenant_id);

CREATE TABLE cart_items (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  cart_id uuid NOT NULL REFERENCES carts(id),
  variant_id uuid NOT NULL REFERENCES variants(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_cents integer NOT NULL CHECK (unit_price_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX cart_items_tenant_cart_variant_uq ON cart_items (tenant_id, cart_id, variant_id);
CREATE INDEX cart_items_tenant_cart_idx ON cart_items (tenant_id, cart_id);

CREATE TABLE orders (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  order_number text NOT NULL,
  idempotency_key text NOT NULL,
  customer_session_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'cancelled')),
  subtotal_cents integer NOT NULL CHECK (subtotal_cents >= 0),
  shipping_cents integer NOT NULL CHECK (shipping_cents >= 0),
  total_cents integer NOT NULL CHECK (total_cents >= 0),
  channel text NOT NULL DEFAULT 'loja',
  shipping_option_id uuid REFERENCES shipping_options(id),
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX orders_tenant_idempotency_key_uq ON orders (tenant_id, idempotency_key);
CREATE UNIQUE INDEX orders_tenant_number_uq ON orders (tenant_id, order_number);
CREATE INDEX orders_tenant_created_idx ON orders (tenant_id, created_at);

CREATE TABLE order_items (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  order_id uuid NOT NULL REFERENCES orders(id),
  variant_id uuid NOT NULL REFERENCES variants(id),
  sku text NOT NULL,
  description text,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_cents integer NOT NULL CHECK (unit_price_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_items_tenant_order_idx ON order_items (tenant_id, order_id);
CREATE INDEX order_items_tenant_variant_idx ON order_items (tenant_id, variant_id);

CREATE TABLE returns (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  order_id uuid NOT NULL REFERENCES orders(id),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved')),
  approved_by text,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX returns_tenant_order_idx ON returns (tenant_id, order_id);

CREATE TABLE return_items (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  return_id uuid NOT NULL REFERENCES returns(id),
  variant_id uuid NOT NULL REFERENCES variants(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX return_items_tenant_return_idx ON return_items (tenant_id, return_id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  order_id uuid NOT NULL REFERENCES orders(id),
  recipient text NOT NULL,
  execution_id uuid NOT NULL,
  trace_id text NOT NULL,
  connector_version text,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX notifications_tenant_idempotency_key_uq
  ON notifications (tenant_id, idempotency_key);
CREATE INDEX notifications_tenant_order_idx ON notifications (tenant_id, order_id);

CREATE TABLE stock_movements (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  variant_id uuid NOT NULL REFERENCES variants(id),
  kind text NOT NULL CHECK (kind IN ('sale', 'restock', 'return')),
  quantity integer NOT NULL CHECK (quantity > 0),
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  order_id uuid REFERENCES orders(id),
  return_id uuid REFERENCES returns(id),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_tenant_variant_idx ON stock_movements (tenant_id, variant_id);
CREATE INDEX stock_movements_tenant_order_idx ON stock_movements (tenant_id, order_id);

CREATE TABLE webnetshop_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  type text NOT NULL,
  actor text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX webnetshop_events_tenant_entity_idx
  ON webnetshop_events (tenant_id, entity_type, entity_id);

-- RLS fail-closed. FORCE também submete o dono das tabelas à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'categories', 'products', 'variants', 'prices', 'shipping_options', 'carts',
    'cart_items', 'orders', 'order_items', 'returns', 'return_items',
    'notifications', 'stock_movements', 'webnetshop_events'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO webnetshop_app', t);
  END LOOP;
END $$;

-- Linhas de pedido, notificações, movimentos de estoque e eventos são
-- append-only. Pedidos podem transitar para cancelado; preços têm vigência
-- encerrada por atualização controlada, sem apagar histórico.
CREATE OR REPLACE FUNCTION fn_webnetshop_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_order_items_immutable
  BEFORE UPDATE OR DELETE ON order_items
  FOR EACH ROW EXECUTE FUNCTION fn_webnetshop_immutable();
CREATE TRIGGER trg_notifications_immutable
  BEFORE UPDATE OR DELETE ON notifications
  FOR EACH ROW EXECUTE FUNCTION fn_webnetshop_immutable();
CREATE TRIGGER trg_stock_movements_immutable
  BEFORE UPDATE OR DELETE ON stock_movements
  FOR EACH ROW EXECUTE FUNCTION fn_webnetshop_immutable();
CREATE TRIGGER trg_webnetshop_events_immutable
  BEFORE UPDATE OR DELETE ON webnetshop_events
  FOR EACH ROW EXECUTE FUNCTION fn_webnetshop_immutable();
