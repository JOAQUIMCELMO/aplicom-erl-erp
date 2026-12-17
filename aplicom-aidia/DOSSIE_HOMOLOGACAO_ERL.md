# Dossiê de homologação ERL — `ai.completion`

**Para:** Admin ERL  
**Assunto:** Solicitação de homologação — `ai.completion` (AIDIA / OpenCode)  
**Referência:** UM-008 (D8) — Promoção pela E R L

Prezados,

Solicito a homologação da capacidade `ai.completion` no catálogo executável do Core, conforme a UM-008 (D8). A promoção e a versão do conector devem ser definidas pela Admin ERL, sem alteração do contrato OpenAPI do Core.

## 1. Capacidade pretendida

- **Código:** `ai.completion`
- **Uso:** geração de texto pelo adaptador OpenAI→Core do AIDIA, consumido pelo OpenCode.
- **Origem de uso:** `origin_app_code=OPENCODE`, fixa no servidor. OPENCODE não é aplicativo do catálogo nem uma 13ª linha de catálogo.
- **Estado atual:** capacidade `a_homologar`; o adaptador valida corpo, `x-aidia-project-id` e token e responde `403 CAPABILITY_NOT_PUBLISHED` antes de chamar o Core, gravar `executions` ou registrar consumo. A rota genérica `POST /api/v1/aidia/capacidades/:codigo/executar` bloqueia em `onRequest`, antes mesmo da autenticação e do corpo. Fail-closed intencional.

## 2. Evidências de conformidade

- Tenant sempre derivado do token validado. Nunca `x-aidia-tenant-id` nem `x-aidia-app-code`; apenas `x-aidia-project-id` com o UUID do projeto.
- Corpo estrito da OpenAI: `stream: true` recusado com `400`. `stream`, `workflow_id` e `budget_mode` não são enviados ao Core; `x-session-id` vira `workflow_ref` opaco.
- Segredos e criptografia exclusivamente no `secret-provider.ts` do Core. Sem Vault, chave estática, `.env` versionado, `SUPABASE_SERVICE_ROLE_KEY`, FCM ou `esm.sh`.
- Valores financeiros em centavos inteiros. Custo ausente permanece `null` — “não informado pelo Core” — nunca `0` nem estimativa local. Projeção não é custo lançado.
- Ledger, catálogo de modelos e fonte de custo continuam apenas no Core. Sem ledger paralelo, trigger local de custo ou tabela duplicando catálogo.
- Controles ativos: A2 (cota, circuit breaker por `workflow_ref`, aviso de 80%), A5 (teto mensal por tenant), A6 (integridade financeira), A7 (limites por `app_code + task_type` e `ERRO_REPETIDO`), A4 (`quality_score` e drift em Evals) e os cinco protocolos de controle (`OBDC` → `EEEE`, em `STANDBY_FIRST`), com `OBDC` em `onRequest` no adaptador antes de qualquer efeito.
- Rastreabilidade: o código do protocolo aplicado é gravado em `aidia_usage.codigo_controle` e o catálogo normativo é servido por `GET /api/v1/aidia/protocolos`, autenticado e somente leitura, com tenant do token. Nenhum segredo ou estado de homologação editável é exposto.
- Aliases são rótulos de política, não modelos de provedor: `aidia-auto-code` → `opencode_code_edit` + `auto`; `aidia-fast-agent` → `opencode_fast_search` + `economy`. Roteamento real de modelo, segredo e preço permanece no Core.

## 3. Validação

- Cadeia oficial: **94 etapas, 0 falhas**.
- Backend AIDIA: **26/26**. Frontend AIDIA: **22/22**.
- Vision: **17 regras, 0 violações**; validador de dados: **DENTRO DO PADRÃO**.
- OpenAPI do Core inalterado — hash `3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24DDB35369F217`.

## 4. Pedido

Promover `ai.completion` no catálogo executável do Core, com versão de conector homologada pela Admin ERL, mantendo o contrato OpenAPI inalterado e o comportamento fail-closed até a publicação.

`embedding.create` e `payment.charge` seguem `a_homologar` e podem ser tratados em solicitações separadas. O procedimento completo da Admin ERL, incluindo os dois portões (catálogo do Core e catálogo universal/gate do aplicativo), está em [`HOMOLOGACAO_RUNBOOK.md`](./HOMOLOGACAO_RUNBOOK.md).

Atenciosamente,  
Time AIDIA / APLICOM

Evidências disponíveis nos commits locais `3bcbf88`, `371109a`, `60bdedc`, `1052af1` e `dff0b0b` — sem push.
