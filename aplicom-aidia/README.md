# APLICOM AIDIA

- **Nome oficial:** APLICOM AIDIA
- **Categoria:** Base — governança de IA (6ª Base)
- **Finalidade:** Planos, cotas, avaliação e controle de consumo de IA
- **Código de contrato:** `APLICOM_AIDIA`
- **Repositório:** `aplicom-aidia/`

Especificação completa: [`SPEC.md`](./SPEC.md).

Esta é a **6ª Base** do ecossistema, responsável pela governança de IA, ao lado de
`aplicom/`, `aplicom-core/`, `aplicom-back/`, `aplicom-vision/` e `aplicom-fiscaly/`.
A gestão de planos, cotas e assinaturas fica em `backend/`; o uso de modelos de IA é
capacidade do APLICOM Core, com segredos guardados apenas no Core. A AIDIA mantém
backend, frontend e banco próprios (`aplicom_aidia`, role `aidia_app`), sem guardar
segredo de provedor, sem escolher provedor, sem fazer fallback local, sem executar
capacidade e sem estimar custo. Catálogos e políticas são globais; consumo e decisões
são escopados por `tenant + app + projeto`.

Nenhuma chave de modelo de IA existe neste repositório ou no frontend.

## Fatia AIDIA-1 — implementada

A primeira fatia entregou o domínio local em `backend/` e as telas em `frontend/`: planos por tenant, assinaturas com upgrade imediato e downgrade no ciclo, cotas com rateio determinístico por projeto, registro idempotente de consumo, relatório de consumo e custo devolvido apenas pelo Core.

A especificação em [`SPEC.md`](./SPEC.md) continua integral e é o alvo normativo. A implementação atual é parcial por decisão de governança: `ai.completion`, `embedding.create` e `payment.charge` permanecem `a_homologar` e são bloqueados com `403 CAPABILITY_NOT_PUBLISHED` antes de qualquer validação de corpo, chamada ao Core, execução ou mudança de estado. Nenhum modelo é publicado sem documentação oficial e homologação ERL. `email.send` segue como demo determinística do Core.

Documentos de homologação: [`HOMOLOGACAO_RUNBOOK.md`](./HOMOLOGACAO_RUNBOOK.md) descreve o procedimento da Admin ERL; os pedidos estão em [`DOSSIE_HOMOLOGACAO_ERL.md`](./DOSSIE_HOMOLOGACAO_ERL.md) (`ai.completion`), [`DOSSIE_HOMOLOGACAO_ERL_EMBEDDING.md`](./DOSSIE_HOMOLOGACAO_ERL_EMBEDDING.md) (`embedding.create`) e [`DOSSIE_HOMOLOGACAO_ERL_PAYMENT.md`](./DOSSIE_HOMOLOGACAO_ERL_PAYMENT.md) (`payment.charge`).

Não foram incluídos provedores, chaves de provedor, roteador de inferência, sync de catálogo externo, licença/Premium, MCP, desktop nem integrações externas. O repositório externo analisado serviu apenas como referência de estrutura e padrões, nunca como código ou autoridade normativa.

O §6 da `SPEC.md` registra o estado original da especificação, anterior à implementação; foi preservado integralmente por determinação de governança e não foi reescrito. O custo financeiro continua `null` porque a API do Core ainda não expõe os valores do ledger; a AIDIA não os estima nem recalcula.

## Protocolos de controle das ações

Os **cinco** códigos normativos — `OBDC`, `IIII`, `PPPP`, `OODA` e `EEEE` — são camadas executáveis do plano de controle, não credenciais nem capacidades do Core. A ordem é fixa: `OBDC` → `IIII` → `PPPP` → `OODA` → `EEEE`. `OBDC` (Obedecer · Bloquear desvios · Determinar · Cumprir) é a regra primária e roda em `onRequest` antes de qualquer autenticação, leitura de corpo, guard, chamada ao Core ou gravação. O modo padrão é `STANDBY_FIRST`: nenhuma ativação espontânea, toda gravação exige gatilho e confirmação prévia, e eventos encerrados são registrados sem modelo generativo. A listagem autorizada, com função, mecanismo e adaptação ERL de cada código, está em `backend/src/core/protocolos.ts`, `SPEC.md` §7.8 e na aba “Protocolos” do frontend; a leitura autenticada é `GET /api/v1/aidia/protocolos`, somente leitura e com tenant do token.

Detalhes operacionais: [`backend/README.md`](./backend/README.md) e [`frontend/README.md`](./frontend/README.md).
