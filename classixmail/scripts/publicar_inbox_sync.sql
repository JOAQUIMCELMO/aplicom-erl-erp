-- Publicação de `email.inbox_sync` no catálogo executável do Core.
--
-- Executar SOMENTE com a role administrativa (DATABASE_ADMIN_URL / aplicom_operator).
-- A role de runtime (aplicom_app) não tem INSERT/UPDATE no catálogo global (D19).
--
-- Ensaio (não grava):
--   psql "$env:DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 -c "BEGIN;" -f classixmail/scripts/publicar_inbox_sync.sql -c "ROLLBACK;"
--
-- Publicação real (grava):
--   psql "$env:DATABASE_ADMIN_URL" -v ON_ERROR_STOP=1 -f classixmail/scripts/publicar_inbox_sync.sql
--
-- O bloco DO é atômico: ou publica tudo, ou não altera nada.
-- Antes de rodar, preencha os parâmetros marcados como "DECISÃO DA ERL".

DO $$
DECLARE
  -- ===================== DECISÃO DA ERL =====================
  v_tenant_slug      text    := 'empresa-piloto';                 -- slug do tenant aprovado
  v_app_code         text    := 'APLICOM_CLASSIXMAIL';            -- aplicativo consumidor
  v_operator         uuid    := '00000000-0000-4000-8000-000000000000'; -- admin ERL responsável
  v_plan_code        text    := 'basico';                         -- plano comercial aprovado
  v_included_limit   integer := 1000;                             -- chamadas incluídas na janela
  v_cost_internal    bigint  := 0;                                -- centavos inteiros, custo interno
  v_charge_allocated bigint  := 0;                                -- centavos inteiros, valor alocado
  v_justificativa    text    := 'Homologação ERL de email.inbox_sync conforme dossiê e checklist aprovados.';
  -- =========================================================

  -- Manifesto e checksum. O checksum é o SHA-256 (UTF-8, bytes exatos) do
  -- manifesto abaixo; a versão publicada é imutável.
  -- sha256 = c9ee5bbd32a0bfd1a7a2b5495696a4f023917167d1992046e217bb5d221d7167
  v_manifest_text    text := '{"environment":"imap","readonly":true,"version":"1.0.0","tls":"required-outside-loopback","commands":["EXAMINE","UID SEARCH","UID FETCH BODY.PEEK[]","LOGOUT"]}';
  v_manifest         jsonb;
  v_checksum         text := 'c9ee5bbd32a0bfd1a7a2b5495696a4f023917167d1992046e217bb5d221d7167';

  v_service_id       uuid;
  v_function_id      uuid;
  v_capability_id    uuid;
  v_capability_state capability_status;
  v_capability_ver   integer;
  v_connector_id     uuid;
  v_connector_type   connector_type;
  v_connector_auth   auth_type;
  v_connector_state  connector_status;
  v_version_id       uuid;
  v_version_state    connector_status;
  v_version_checksum text;
  v_operation_id     uuid;
  v_operation_cap    uuid;
  v_operation_state  timestamptz;
  v_plan_id          uuid;
  v_tenant_id        uuid;
  v_app_id           uuid;
  v_cap_plans        integer;
BEGIN
  IF length(btrim(v_justificativa)) < 20 THEN
    RAISE EXCEPTION 'Justificativa da promoção ausente ou curta.';
  END IF;
  IF v_included_limit < 0 OR v_cost_internal < 0 OR v_charge_allocated < 0 THEN
    RAISE EXCEPTION 'Plano inválido: valores não podem ser negativos.';
  END IF;

  v_manifest := v_manifest_text::jsonb;

  ---------------------------------------------------------------------------
  -- 1. Pré-condições de catálogo base
  ---------------------------------------------------------------------------
  SELECT id INTO v_service_id
    FROM services
   WHERE code = 'email' AND deleted_at IS NULL;
  IF v_service_id IS NULL THEN
    RAISE EXCEPTION 'Serviço email não existe no catálogo do Core.';
  END IF;

  SELECT id INTO v_tenant_id
    FROM tenants
   WHERE slug = v_tenant_slug AND deleted_at IS NULL;
  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Tenant % não encontrado.', v_tenant_slug;
  END IF;
  IF (SELECT status FROM tenants WHERE id = v_tenant_id) <> 'active' THEN
    RAISE EXCEPTION 'Tenant % não está ativo.', v_tenant_slug;
  END IF;

  SELECT id INTO v_app_id
    FROM apps
   WHERE code = v_app_code AND deleted_at IS NULL;
  IF v_app_id IS NULL THEN
    RAISE EXCEPTION 'Aplicativo % não encontrado.', v_app_code;
  END IF;
  IF (SELECT status FROM apps WHERE id = v_app_id) <> 'active' THEN
    RAISE EXCEPTION 'Aplicativo % não está ativo.', v_app_code;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM app_tenants
     WHERE tenant_id = v_tenant_id AND app_id = v_app_id AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Aplicativo % não está habilitado no tenant %.', v_app_code, v_tenant_slug;
  END IF;

  SELECT id INTO v_plan_id
    FROM plans
   WHERE code = v_plan_code AND status = 'active' AND deleted_at IS NULL;
  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Plano % inexistente ou inativo.', v_plan_code;
  END IF;

  ---------------------------------------------------------------------------
  -- 2. Função de serviço `inbox_sync`
  ---------------------------------------------------------------------------
  IF EXISTS (
    SELECT 1 FROM service_functions
     WHERE service_id = v_service_id AND code = 'inbox_sync' AND deleted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'service_functions.inbox_sync existe removida (soft delete); exige intervenção administrativa.';
  END IF;

  SELECT id INTO v_function_id
    FROM service_functions
   WHERE service_id = v_service_id AND code = 'inbox_sync' AND deleted_at IS NULL;
  IF v_function_id IS NULL THEN
    INSERT INTO service_functions (id, service_id, code, name)
    VALUES (gen_random_uuid(), v_service_id, 'inbox_sync', 'Sincronizar caixa de entrada')
    RETURNING id INTO v_function_id;
  END IF;

  ---------------------------------------------------------------------------
  -- 3. Capacidade `email.inbox_sync`
  ---------------------------------------------------------------------------
  IF EXISTS (
    SELECT 1 FROM capabilities WHERE code = 'email.inbox_sync' AND deleted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Capacidade email.inbox_sync existe removida (soft delete); exige intervenção administrativa.';
  END IF;

  SELECT id, status, version INTO v_capability_id, v_capability_state, v_capability_ver
    FROM capabilities
   WHERE code = 'email.inbox_sync' AND deleted_at IS NULL;
  IF v_capability_id IS NULL THEN
    INSERT INTO capabilities
      (id, service_id, function_id, code, status, version, promoted_by, promoted_at)
    VALUES
      (gen_random_uuid(), v_service_id, v_function_id, 'email.inbox_sync', 'draft', 1, NULL, NULL)
    RETURNING id, status, version INTO v_capability_id, v_capability_state, v_capability_ver;
  END IF;
  IF v_capability_state = 'suspended' THEN
    RAISE EXCEPTION 'Capacidade suspensa: reative com decisão registrada, não por este script.';
  END IF;

  ---------------------------------------------------------------------------
  -- 4. Conector `imap_readonly` e versão `1.0.0`
  ---------------------------------------------------------------------------
  SELECT id, type, auth_type, status
    INTO v_connector_id, v_connector_type, v_connector_auth, v_connector_state
    FROM connectors
   WHERE code = 'imap_readonly' AND deleted_at IS NULL;
  IF v_connector_id IS NULL THEN
    INSERT INTO connectors (id, code, type, auth_type, status)
    VALUES (gen_random_uuid(), 'imap_readonly', 'internal', 'none', 'active')
    RETURNING id, status INTO v_connector_id, v_connector_state;
  ELSE
    IF v_connector_type <> 'internal' OR v_connector_auth <> 'none' THEN
      RAISE EXCEPTION 'Conector imap_readonly com tipo/auth divergente do contrato (internal/none).';
    END IF;
    IF v_connector_state = 'suspended' THEN
      RAISE EXCEPTION 'Conector imap_readonly suspenso: reative com decisão registrada.';
    END IF;
  END IF;

  SELECT id, status, checksum INTO v_version_id, v_version_state, v_version_checksum
    FROM connector_versions
   WHERE connector_id = v_connector_id AND version = '1.0.0';
  IF v_version_id IS NULL THEN
    INSERT INTO connector_versions
      (id, connector_id, version, manifest, checksum, status, published_at, published_by)
    VALUES
      (gen_random_uuid(), v_connector_id, '1.0.0', v_manifest, v_checksum, 'published', now(), v_operator)
    RETURNING id INTO v_version_id;
  ELSE
    IF v_version_state = 'suspended' THEN
      RAISE EXCEPTION 'Versão 1.0.0 suspensa: reative com decisão registrada.';
    END IF;
    IF v_version_checksum <> v_checksum THEN
      RAISE EXCEPTION 'Versão 1.0.0 já registrada com outro checksum (%). Versão publicada é imutável; abra nova versão.', v_version_checksum;
    END IF;
    UPDATE connector_versions
       SET status = 'published',
           published_at = COALESCE(published_at, now()),
           published_by = COALESCE(published_by, v_operator)
     WHERE id = v_version_id;
  END IF;

  UPDATE connectors
     SET status = 'active', current_version_id = v_version_id
   WHERE id = v_connector_id;

  ---------------------------------------------------------------------------
  -- 5. Operação `read_inbox` (exatamente uma, contrato do conector)
  ---------------------------------------------------------------------------
  SELECT id, capability_id, deleted_at
    INTO v_operation_id, v_operation_cap, v_operation_state
    FROM connector_operations
   WHERE connector_version_id = v_version_id AND code = 'read_inbox';
  IF v_operation_id IS NOT NULL THEN
    IF v_operation_state IS NOT NULL THEN
      RAISE EXCEPTION 'Operação read_inbox existe removida (soft delete); exige intervenção administrativa.';
    END IF;
    IF v_operation_cap <> v_capability_id THEN
      RAISE EXCEPTION 'Operação read_inbox já vinculada a outra capacidade.';
    END IF;
  ELSE
    INSERT INTO connector_operations
      (id, connector_version_id, capability_id, code, input_schema, output_schema,
       timeout_ms, retry_policy, idempotency_required)
    VALUES (
      gen_random_uuid(),
      v_version_id,
      v_capability_id,
      'read_inbox',
      $input${
        "type": "object",
        "required": ["host", "port", "secure", "username", "secretRef"],
        "properties": {
          "host": { "type": "string" },
          "port": { "type": "integer" },
          "secure": { "type": "boolean" },
          "username": { "type": "string" },
          "secretRef": { "type": "string" },
          "mailbox": { "type": "string" },
          "startUid": { "type": "integer" },
          "limit": { "type": "integer" }
        },
        "additionalProperties": false
      }$input$::jsonb,
      $output${
        "type": "object",
        "required": ["uidValidity", "messages", "lastUid", "hasMore"],
        "properties": {
          "uidValidity": { "type": "integer" },
          "messages": { "type": "array" },
          "lastUid": { "type": "integer" },
          "hasMore": { "type": "boolean" }
        },
        "additionalProperties": false
      }$output$::jsonb,
      15000,
      '{"attempts": 1, "backoffMs": 0}'::jsonb,
      true
    );
  END IF;

  ---------------------------------------------------------------------------
  -- 6. Oferta comercial (service_plans)
  ---------------------------------------------------------------------------
  SELECT count(*) INTO v_cap_plans
    FROM service_plans
   WHERE plan_id = v_plan_id AND capability_id = v_capability_id
     AND deleted_at IS NULL;
  IF v_cap_plans = 0 THEN
    INSERT INTO service_plans
      (id, plan_id, capability_id, included_limit, cost_internal_cents,
       charge_allocated_cents, overage_allowed)
    VALUES
      (gen_random_uuid(), v_plan_id, v_capability_id, v_included_limit,
       v_cost_internal, v_charge_allocated, false);
  ELSE
    IF EXISTS (
      SELECT 1 FROM service_plans
       WHERE plan_id = v_plan_id AND capability_id = v_capability_id
         AND deleted_at IS NULL
         AND (included_limit, cost_internal_cents, charge_allocated_cents)
             IS DISTINCT FROM (v_included_limit, v_cost_internal, v_charge_allocated)
    ) THEN
      RAISE EXCEPTION 'Oferta já existente diverge dos valores informados. Ajuste de preço exige decisão própria.';
    END IF;
  END IF;

  ---------------------------------------------------------------------------
  -- 7. Concessões: app, tenant e integração
  ---------------------------------------------------------------------------
  INSERT INTO app_capabilities (id, app_id, capability_id, status)
  VALUES (gen_random_uuid(), v_app_id, v_capability_id, 'active')
  ON CONFLICT (app_id, capability_id)
  DO UPDATE SET status = 'active', updated_at = now();

  IF NOT EXISTS (
    SELECT 1 FROM service_permissions
     WHERE tenant_id = v_tenant_id AND app_id = v_app_id
       AND capability_id = v_capability_id
       AND revoked_at IS NULL AND deleted_at IS NULL
  ) THEN
    INSERT INTO service_permissions
      (id, tenant_id, app_id, capability_id, granted_by)
    VALUES
      (gen_random_uuid(), v_tenant_id, v_app_id, v_capability_id, v_operator);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM tenant_integrations
     WHERE tenant_id = v_tenant_id AND connector_version_id = v_version_id
       AND status = 'active' AND deleted_at IS NULL
  ) THEN
    INSERT INTO tenant_integrations
      (id, tenant_id, connector_version_id, status, enabled_by)
    VALUES
      (gen_random_uuid(), v_tenant_id, v_version_id, 'active', v_operator);
  END IF;

  ---------------------------------------------------------------------------
  -- 8. Promoção e trilha
  ---------------------------------------------------------------------------
  IF v_capability_state <> 'published' THEN
    UPDATE capabilities
       SET status = 'published',
           promoted_by = v_operator,
           promoted_at = now(),
           version = v_capability_ver + 1
     WHERE id = v_capability_id;

    INSERT INTO promotion_logs
      (id, capability_id, from_state, to_state, promoted_by, justification)
    VALUES
      (gen_random_uuid(), v_capability_id, v_capability_state::text, 'published',
       v_operator, v_justificativa);
  END IF;

  RAISE NOTICE 'email.inbox_sync publicado. capability=%, conector=%, versão=%, tenant=%, app=%',
    v_capability_id, v_connector_id, v_version_id, v_tenant_id, v_app_id;
END $$;
