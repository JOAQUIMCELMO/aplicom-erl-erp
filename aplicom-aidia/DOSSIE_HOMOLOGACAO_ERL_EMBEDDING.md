# Dossiê de homologação ERL — `embedding.create`

**Para:** Admin ERL  
**Assunto:** Solicitação de homologação — `embedding.create` (AIDIA)  
**Referência:** UM-008 (D8) — Promoção pela E R L

Prezados,

Solicito a homologação da capacidade `embedding.create` no catálogo executável do Core,
conforme a UM-008 (D8). A promoção, a versão do conector e o modelo de embedding devem ser
definidos pela Admin ERL, sem alteração do contrato OpenAPI do Core.

## 1. Capacidade pretendida

- **Código:** `embedding.create`
- **Uso:** geração de vetores para busca semântica no AIDIA, conforme RF-AID-004, e base para a
  busca semântica prevista na ERLy (RF-ERL-005).
- **Estado atual:** `a_homologar`. O AIDIA responde `403 CAPABILITY_NOT_PUBLISHED` antes de ler
  o corpo, chamar o Core, gravar `executions` ou registrar consumo. Nenhum índice vetorial é
  construído nesta fatia e nenhum modelo local é executado.
- **Fronteira:** o Core continua sendo o único executor, o guardião das chaves e a fonte do
  custo. O AIDIA não escolhe provedor, não guarda segredo e não calcula embedding localmente.

## 2. Evidências de conformidade

- Tenant sempre derivado do token validado; apenas `x-aidia-project-id` identifica o projeto.
  Nunca `x-aidia-tenant-id` ou `x-aidia-app-code`.
- Nenhuma chave de provedor no repositório, no frontend, no `.env` versionado ou no runtime do
  AIDIA. Segredo e criptografia exclusivamente no `secret-provider.ts` do Core.
- Sem `stream`, `workflow_id` ou `budget_mode` enviados ao Core; sem cache de resposta e sem ML
  local no AIDIA.
- Custo ausente permanece `null` e é exibido como “não informado pelo Core”; nunca `0` nem
  estimativa local.
- Idempotência, timeout, retry e limites de payload definidos no catálogo do Core. O AIDIA não
  duplica essas regras nem mantém catálogo paralelo.
- RLS com `ENABLE` + `FORCE` e policy `p_tenant` nas tabelas do tenant; nenhuma leitura cruzada.
- Bloqueio fail-closed coberto por teste em `aplicom-aidia/backend/tests/unit/fail-closed.test.ts` e
  pela rota genérica `POST /api/v1/aidia/capacidades/:codigo/executar`, que nega em `onRequest`.

## 3. Validação atual

- Backend AIDIA: **26/26**. Frontend AIDIA: **22/22**.
- Cadeia oficial: **94 etapas, 0 falhas**.
- OpenAPI do Core inalterado — hash
  `3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24DDB35369F217`.

## 4. Pedido

Promover `embedding.create` no catálogo executável do Core, com versão de conector homologada
pela Admin ERL e segredo guardado apenas no Core. Manter o contrato OpenAPI inalterado e o
comportamento fail-closed até a publicação.

A liberação no AIDIA depende também da atualização autorizada do catálogo universal
(`aplicom/src/motor/capacidades.ts`) e do gate local, conforme
[`HOMOLOGACAO_RUNBOOK.md`](./HOMOLOGACAO_RUNBOOK.md).

Atenciosamente,  
Time AIDIA / APLICOM
