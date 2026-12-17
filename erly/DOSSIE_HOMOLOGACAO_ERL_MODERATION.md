# Dossiê de homologação ERL — `moderation.check`

**Para:** Admin ERL  
**Assunto:** Solicitação de homologação — `moderation.check` (APLICOM ERLy)  
**Referência:** UM-008 (D8) — Promoção pela E R L

Prezados,

Solicito a homologação da capacidade `moderation.check` para a verificação externa de conteúdo
na APLICOM ERLy, conforme a UM-008 (D8). A promoção, a versão do conector e o modelo de
moderação devem ser definidos pela Admin ERL, sem alteração do contrato OpenAPI do Core.

## 1. Capacidade pretendida

- **Código:** `moderation.check`
- **Uso:** verificação externa de conteúdo na ERLy, complementando a política local e
  determinística que já bloqueia credenciais e tentativas de alteração de instruções.
- **Estado atual:** `a_homologar`. A ERLy responde `403 CAPABILITY_NOT_PUBLISHED` em
  `onRequest`, antes de autenticação, corpo, chamada ao Core, execução ou mudança de estado.
  Nenhum texto é enviado a provedor externo nesta fatia.
- **Fronteira:** o Core é o único executor, o guardião das chaves e a fonte do custo. A ERLy
  não escolhe provedor, não guarda segredo e não mantém modelo local.

## 2. Evidências de conformidade

- A política local de `erly/backend/src/core/moderacao.ts` é determinística, não usa rede e
  cobre credenciais e injeção de instruções em português e inglês. Ela permanece como primeira
  barreira; a capacidade externa só é chamada depois da publicação e da autorização.
- Bloqueio fail-closed em `erly/backend/src/core/capacidades.ts`: `exigirHomologacao()` sempre
  lança `403`, e `modelosPublicados()` permanece vazio até autorização específica. O bloqueio
  roda em `onRequest` na rota genérica `POST /api/v1/erly/capacidades/:codigo/executar`.
- Tenant sempre derivado do token validado. Nenhuma chave de provedor no repositório, no
  frontend ou no `.env` versionado; segredo exclusivamente no `secret-provider.ts` do Core.
- Sem `stream`, `workflow_id` ou `budget_mode` enviados ao Core; sem cache de resposta e sem ML
  local na ERLy.
- Custo ausente permanece `null` e é exibido como “não informado pelo Core”; nunca `0` nem
  estimativa local.
- Idempotência, timeout, retry e limites definidos no catálogo do Core; a ERLy não duplica
  catálogo nem mantém ledger paralelo.
- RLS com `ENABLE` + `FORCE` e policy `p_tenant` nas tabelas do tenant; nenhuma leitura cruzada.

## 3. Validação atual

- Backend ERLy: **20/20**. Frontend ERLy: **27/27**.
- Cadeia oficial: **94 etapas, 0 falhas**.
- OpenAPI do Core inalterado — hash
  `3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24DDB35369F217`.

## 4. Pedido

Promover `moderation.check` no catálogo executável do Core, com versão de conector homologada
pela Admin ERL e segredo guardado apenas no Core. Manter o contrato OpenAPI inalterado e o
comportamento fail-closed até a publicação.

A liberação na ERLy depende também da atualização autorizada do catálogo universal
(`aplicom/src/motor/capacidades.ts`) e do gate local, conforme
[`../aplicom-aidia/HOMOLOGACAO_RUNBOOK.md`](../aplicom-aidia/HOMOLOGACAO_RUNBOOK.md).

Atenciosamente,  
Time ERLy / APLICOM
