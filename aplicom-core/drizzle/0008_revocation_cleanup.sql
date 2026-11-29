-- M18: revogações valem apenas enquanto o token é válido.
CREATE INDEX IF NOT EXISTS ix_revoked_jti_expires ON revoked_jti (expires_at);

-- Limpeza inicial; o worker de manutenção repete a cada hora.
DELETE FROM revoked_jti WHERE expires_at <= now();
DELETE FROM idempotency_records WHERE expires_at <= now();
