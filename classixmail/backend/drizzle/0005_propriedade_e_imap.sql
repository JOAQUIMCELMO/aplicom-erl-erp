-- Dono da conta, usuários de confiança e configuração IMAP.
-- O acervo continua da empresa (tenant). Só o dono sincroniza/copia.
-- Contas legadas sem dono permanecem no banco, mas ficam inacessíveis até
-- serem recriadas ou receberem dono por intervenção administrativa segura.

ALTER TABLE email_accounts
  ADD COLUMN owner_user_id uuid,
  ADD COLUMN imap_host text,
  ADD COLUMN imap_port integer,
  ADD COLUMN imap_secure boolean NOT NULL DEFAULT true,
  ADD COLUMN imap_username text,
  ADD COLUMN mailbox text NOT NULL DEFAULT 'INBOX';

ALTER TABLE email_accounts
  ADD CONSTRAINT email_accounts_imap_port_check
    CHECK (imap_port IS NULL OR (imap_port >= 1 AND imap_port <= 65535));

CREATE INDEX email_accounts_tenant_owner_idx
  ON email_accounts (tenant_id, owner_user_id);

CREATE TABLE email_account_viewers (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  account_id uuid NOT NULL REFERENCES email_accounts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  granted_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_account_viewers_user_check CHECK (user_id <> '00000000-0000-0000-0000-000000000000'::uuid)
);

CREATE UNIQUE INDEX email_account_viewers_account_user_uq
  ON email_account_viewers (account_id, user_id);
CREATE INDEX email_account_viewers_tenant_user_idx
  ON email_account_viewers (tenant_id, user_id);

ALTER TABLE email_account_viewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_account_viewers FORCE ROW LEVEL SECURITY;
CREATE POLICY p_tenant ON email_account_viewers
  USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON email_account_viewers TO classixmail_app;
