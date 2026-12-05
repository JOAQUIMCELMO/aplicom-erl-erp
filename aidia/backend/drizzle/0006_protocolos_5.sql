-- Consolida os protocolos de controle em cinco códigos, em ordem fixa:
-- OBDC → IIII → PPPP → OODA → EEEE.
--
-- A 0005 permanece intacta como histórico. Esta migração normaliza linhas já
-- gravadas e aperta a restrição para aceitar somente os cinco códigos vigentes.
-- Nenhum valor financeiro, segredo ou capacidade do Core é alterado aqui.

ALTER TABLE aidia_usage
  DROP CONSTRAINT IF EXISTS aidia_usage_codigo_controle_check;

UPDATE aidia_usage
   SET codigo_controle = CASE codigo_controle
     WHEN 'OOOO' THEN 'OODA'
     WHEN 'AAAA' THEN 'OODA'
     WHEN 'CCCC' THEN 'PPPP'
     ELSE codigo_controle
   END
 WHERE codigo_controle IN ('OOOO', 'AAAA', 'CCCC');

ALTER TABLE aidia_usage
  ADD CONSTRAINT aidia_usage_codigo_controle_check
    CHECK (codigo_controle IS NULL OR codigo_controle IN (
      'OBDC', 'IIII', 'PPPP', 'OODA', 'EEEE'
    ));
