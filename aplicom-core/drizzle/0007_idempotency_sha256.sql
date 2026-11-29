-- M01: request_hash passa de FNV-1a (8 hex) para SHA-256 (64 hex).
-- Registros antigos não podem ser comparados com o novo algoritmo:
-- descartá-los evita IDEMPOTENCY_CONFLICT em reenvios legítimos.
TRUNCATE TABLE idempotency_records;
