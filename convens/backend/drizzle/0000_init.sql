-- Schema de domínio do APLICOM CONVENS. Nenhuma regra universal reside aqui:
-- autenticação, capacidade, segredos, auditoria e medição ficam no Core.
-- Capacidades whatsapp.send e payment.charge estão a homologar (D17): nenhuma
-- tabela registra credencial de provedor, nenhuma mensagem é enviada e nenhum
-- pedido nasce confirmado.

CREATE TABLE contacts (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('cliente', 'empresa_compradora')),
  origem text NOT NULL,
  oportunidade_ref text,
  consentimento boolean NOT NULL,
  anonimizado boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX contacts_tenant_email_uq ON contacts (tenant_id, lower(email));

CREATE TABLE contact_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  contact_id uuid NOT NULL REFERENCES contacts(id),
  type text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contact_events_tenant_contact_idx
  ON contact_events (tenant_id, contact_id);

CREATE TABLE conversations (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  contact_id uuid NOT NULL REFERENCES contacts(id),
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'email')),
  assunto text NOT NULL,
  status text NOT NULL CHECK (status IN ('aberta', 'em_atendimento', 'encerrada')),
  operator text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX conversations_tenant_contact_idx
  ON conversations (tenant_id, contact_id);

CREATE TABLE conversation_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES conversations(id),
  type text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX conversation_events_tenant_conversation_idx
  ON conversation_events (tenant_id, conversation_id);

CREATE TABLE conversation_tags (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES conversations(id),
  tag text NOT NULL,
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX conversation_tags_tenant_conversation_tag_uq
  ON conversation_tags (tenant_id, conversation_id, tag);

CREATE TABLE messages (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES conversations(id),
  direction text NOT NULL CHECK (direction IN ('inbound')),
  body text NOT NULL,
  status text NOT NULL CHECK (status IN ('registrada')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_tenant_conversation_idx ON messages (tenant_id, conversation_id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES conversations(id),
  idempotency_key text NOT NULL,
  execution_id uuid NOT NULL,
  trace_id text NOT NULL,
  connector_version text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX notifications_tenant_idempotency_key_uq
  ON notifications (tenant_id, idempotency_key);
CREATE INDEX notifications_tenant_conversation_idx
  ON notifications (tenant_id, conversation_id);

CREATE TABLE catalog_items (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  sku text NOT NULL,
  name text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Za-z]{3}$'),
  available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX catalog_items_tenant_sku_uq ON catalog_items (tenant_id, sku);

CREATE TABLE orders (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES conversations(id),
  idempotency_key text NOT NULL,
  total_cents bigint NOT NULL CHECK (total_cents > 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Za-z]{3}$'),
  status text NOT NULL CHECK (status IN ('pending_homologacao')),
  actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX orders_tenant_idempotency_key_uq
  ON orders (tenant_id, idempotency_key);

CREATE TABLE order_items (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  order_id uuid NOT NULL REFERENCES orders(id),
  sku text NOT NULL,
  name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_amount_cents bigint NOT NULL CHECK (unit_amount_cents > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_items_tenant_order_idx ON order_items (tenant_id, order_id);

-- RLS fail-closed (D3). FORCE também submete o dono das tabelas à política.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'contacts', 'contact_events', 'conversations', 'conversation_events',
    'conversation_tags', 'messages', 'notifications', 'catalog_items',
    'orders', 'order_items'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO convens_app', t
    );
  END LOOP;
END $$;

-- Eventos, mensagens, notificações e itens de pedido são append-only:
-- atualizações e exclusões são bloqueadas mesmo para a role de runtime.
CREATE OR REPLACE FUNCTION fn_convens_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela append-only: %', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

CREATE TRIGGER trg_contact_events_immutable
  BEFORE UPDATE OR DELETE ON contact_events
  FOR EACH ROW EXECUTE FUNCTION fn_convens_immutable();

CREATE TRIGGER trg_conversation_events_immutable
  BEFORE UPDATE OR DELETE ON conversation_events
  FOR EACH ROW EXECUTE FUNCTION fn_convens_immutable();

CREATE TRIGGER trg_messages_immutable
  BEFORE UPDATE OR DELETE ON messages
  FOR EACH ROW EXECUTE FUNCTION fn_convens_immutable();

CREATE TRIGGER trg_notifications_immutable
  BEFORE UPDATE OR DELETE ON notifications
  FOR EACH ROW EXECUTE FUNCTION fn_convens_immutable();

CREATE TRIGGER trg_order_items_immutable
  BEFORE UPDATE OR DELETE ON order_items
  FOR EACH ROW EXECUTE FUNCTION fn_convens_immutable();
