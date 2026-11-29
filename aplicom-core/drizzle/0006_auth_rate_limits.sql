-- Contadores de tentativas de autenticação (A05).
-- Tabela global: identificador é hash SHA-256, nunca IP ou e-mail em claro (LGPD).
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  id uuid PRIMARY KEY,
  bucket varchar(32) NOT NULL,
  identifier_hash varchar(64) NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_auth_rate_limit UNIQUE (bucket, identifier_hash)
);

REVOKE ALL ON auth_rate_limits FROM PUBLIC, aplicom_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_rate_limits TO aplicom_admin;

CREATE INDEX IF NOT EXISTS ix_auth_rate_limit_window ON auth_rate_limits (bucket, window_start);
