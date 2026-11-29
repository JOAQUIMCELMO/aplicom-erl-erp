-- B05: preserva o nome da capacidade no momento da execução.
ALTER TABLE executions ADD COLUMN IF NOT EXISTS capability_code varchar(128);

UPDATE executions e
SET capability_code = c.code
FROM capabilities c
WHERE c.id = e.capability_id AND e.capability_code IS NULL;
