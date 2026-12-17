# Dossiê de homologação ERL — `payment.charge`

**Para:** Admin ERL  
**Assunto:** Solicitação de homologação — `payment.charge` (AIDIA)  
**Referência:** UM-008 (D8) — Promoção pela E R L

Prezados,

Solicito a homologação da capacidade `payment.charge` para o uso do AIDIA na cobrança de
assinaturas e excesso de consumo, conforme a UM-008 (D8). A promoção, a versão do conector e o
meio de pagamento devem ser definidos pela Admin ERL, sem alteração do contrato OpenAPI do Core.

## 1. Capacidade pretendida

- **Código:** `payment.charge`
- **Uso no AIDIA:** cobrança de assinatura e de excesso sobre a cota, com valor em centavos
  inteiros e vínculo ao tenant e ao projeto.
- **Estado atual:** `a_homologar`. O AIDIA responde `403 CAPABILITY_NOT_PUBLISHED` antes de ler
  o corpo, chamar o Core, gravar `executions` ou registrar consumo. Nenhuma cobrança é criada,
  confirmada ou debitada nesta fatia.
- **Fronteira:** o Core é o único executor, o guardião do segredo do meio de pagamento e a fonte
  do custo e da cobrança alocada. O AIDIA não processa cartão, não guarda dado sensível de
  pagamento e não mantém ledger paralelo.

## 2. Evidências de conformidade

- Valores financeiros em centavos inteiros (`cost_internal_cents`, `price_cents`,
  `charge_allocated_cents`). O AIDIA não usa `NUMERIC(12,6)` nem estima preço.
- Custo ausente permanece `null` e aparece como “não informado pelo Core”; nunca `0` nem
  projeção local.
- Tenant sempre derivado do token validado; apenas `x-aidia-project-id`. Nunca
  `x-aidia-tenant-id` ou `x-aidia-app-code`.
- Nenhuma chave de meio de pagamento no repositório, no frontend, no `.env` versionado ou no
  runtime do AIDIA. Segredo exclusivamente no `secret-provider.ts` do Core.
- Sem `stream`, `workflow_id` ou `budget_mode` enviados ao Core. Idempotência obrigatória para
  evitar cobrança duplicada.
- Sem ledger paralelo, trigger local de custo ou tabela que duplique o catálogo do Core.
- Bloqueio fail-closed coberto por teste em `aplicom-aidia/backend/tests/unit/fail-closed.test.ts` e
  pela rota genérica `POST /api/v1/aidia/capacidades/:codigo/executar`, que nega em `onRequest`.
- A habilitação é por app e por tenant (`app_capabilities`, `service_permissions` e
  `tenant_integrations`); esta solicitação cobre o uso pelo AIDIA. Outros aplicativos devem
  registrar sua própria justificativa de uso.

## 3. Validação atual

- Backend AIDIA: **26/26**. Frontend AIDIA: **22/22**.
- Cadeia oficial: **94 etapas, 0 falhas**.
- OpenAPI do Core inalterado — hash
  `3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24DDB35369F217`.

## 4. Pedido

Promover `payment.charge` no catálogo executável do Core, com versão de conector homologada
pela Admin ERL e segredo guardado apenas no Core. Manter o contrato OpenAPI inalterado e o
comportamento fail-closed até a publicação.

A liberação no AIDIA depende também da atualização autorizada do catálogo universal
(`aplicom/src/motor/capacidades.ts`) e do gate local, conforme
[`HOMOLOGACAO_RUNBOOK.md`](./HOMOLOGACAO_RUNBOOK.md).

Atenciosamente,  
Time AIDIA / APLICOM
