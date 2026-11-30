-- Protocolos de controle das ações: o código aplicado é decidido no AIDIA.
-- Nenhum valor financeiro, segredo ou capacidade do Core é alterado aqui.

ALTER TABLE aidia_usage
  ADD COLUMN codigo_controle text,
  ADD CONSTRAINT aidia_usage_codigo_controle_check
    CHECK (codigo_controle IS NULL OR codigo_controle IN (
      'OBDC', 'OOOO', 'AAAA', 'PPPP', 'EEEE', 'CCCC', 'IIII', 'OODA'
    ));

CREATE INDEX aidia_usage_tenant_controle_idx
  ON aidia_usage (tenant_id, codigo_controle, created_at DESC)
  WHERE codigo_controle IS NOT NULL;
