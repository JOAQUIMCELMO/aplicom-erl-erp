# APLICOM AIDIA

- **Nome oficial:** APLICOM AIDIA
- **Família:** Serviços CLASSIX
- **Finalidade:** Gestão de planos de IA
- **Código de aplicativo:** `APLICOM_AIDIA`
- **Repositório:** `aidia/`

Especificação completa: [`SPEC.md`](./SPEC.md).

Este é um **aplicativo**. Não confundir com `aplicom-vision/`, que contém somente design e layout. A gestão de planos, cotas e assinaturas fica em `backend/`; o uso de modelos de IA é capacidade do APLICOM Core, com segredos guardados apenas no Core.

Nenhuma chave de modelo de IA existe neste repositório ou no frontend.

## Fatia AIDIA-1 — implementada

A primeira fatia entregou o domínio local em `backend/` e as telas em `frontend/`: planos por tenant, assinaturas com upgrade imediato e downgrade no ciclo, cotas com rateio determinístico por projeto, registro idempotente de consumo, relatório de consumo e custo devolvido apenas pelo Core.

A especificação em [`SPEC.md`](./SPEC.md) continua integral e é o alvo normativo. A implementação atual é parcial por decisão de governança: `ai.completion`, `embedding.create` e `payment.charge` permanecem `a_homologar` e são bloqueados com `403 CAPABILITY_NOT_PUBLISHED` antes de qualquer validação de corpo, chamada ao Core, execução ou mudança de estado. Nenhum modelo é publicado sem documentação oficial e homologação ERL. `email.send` segue como demo determinística do Core.

Não foram incluídos provedores, chaves de provedor, roteador de inferência, sync de catálogo externo, licença/Premium, MCP, desktop nem integrações externas. O repositório externo analisado serviu apenas como referência de estrutura e padrões, nunca como código ou autoridade normativa.

O §6 da `SPEC.md` registra o estado original da especificação, anterior à implementação; foi preservado integralmente por determinação de governança e não foi reescrito. O custo financeiro continua `null` porque a API do Core ainda não expõe os valores do ledger; a AIDIA não os estima nem recalcula.

Detalhes operacionais: [`backend/README.md`](./backend/README.md) e [`frontend/README.md`](./frontend/README.md).
