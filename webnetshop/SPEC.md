# WEBNETSHOP — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | WEBNETSHOP |
| Família / categoria | Comércio eletrônico |
| Finalidade | Plataforma de comércio eletrônico |
| Código de aplicativo | `WEBNETSHOP` |
| Repositório | `webnetshop/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

## 2. Fronteira de responsabilidade

**Fica no backend do WEBNETSHOP (D6):** catálogo, carrinho, preços, cupons, pedidos, estoque de varejo, frete calculado, devoluções e relatórios de venda.

**Fica no APLICOM Core:** identidade, `tenant_id`, autorização de capacidade, cobrança, envio de e-mail, segredos de pagamento, idempotência, auditoria, medição e quota.

**Fica no APLICOM Vision:** exclusivamente design e layout de vitrine, carrinho e checkout.

**Proibido:** chamar API de pagamento ou transportadora diretamente; guardar token de cartão; expor URL de fornecedor; duplicar regra de pagamento que já pertence ao Core.

## 3. Requisitos funcionais

- **RF-WEB-001 — Catálogo.** Manter produtos, variantes, categorias e preços por tenant, com publicação controlada.
- **RF-WEB-002 — Carrinho.** Persistir carrinho por sessão, recalculando preço e disponibilidade antes do checkout.
- **RF-WEB-003 — Checkout atômico (sem cobrança).** Criar pedido de forma atômica: preço travado, estoque baixado com bloqueio de linha e chave de idempotência de domínio. O pedido nasce `pending_payment`; nenhuma cobrança é solicitada.
- **RF-WEB-004 — Pagamento (fail-closed).** `payment.charge` está a homologar (D17): a rota devolve `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem chamar o Core, sem gravar `executions` e sem mudar status. O app não conhece gateway, chave ou dados brutos de fornecedor; o único `execution_id` disponível é o de `email.send`.
- **RF-WEB-005 — Frete.** Apresentar opções cadastradas pelo próprio tenant, sem transportadora, URL ou token. `shipping.quote` está a homologar e sua rota devolve `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo.
- **RF-WEB-006 — Notificação.** Enviar confirmação e acompanhamento via `email.send` do Core.
- **RF-WEB-007 — Devolução.** Registrar solicitação de troca ou reembolso, com aprovação interna que devolve estoque e registra evento. `payment.refund` está a homologar e sua rota devolve `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo; nenhum estorno é executado.
- **RF-WEB-008 — Relatórios.** Gerar vendas por período, produto e canal a partir dos pedidos do tenant.

## 4. Critérios de aceitação

- **CA-WEB-001** — Produto, pedido e carrinho de um tenant nunca aparecem para outro.
- **CA-WEB-002** — Repetir a mesma chave de idempotência no checkout devolve o pedido original, sem segunda baixa de estoque e sem segundo e-mail; nenhuma cobrança é tentada.
- **CA-WEB-003** — `payment.charge`, `payment.refund` e `shipping.quote` devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem chamada ao Core, sem `trace_id` de execução e sem mensagem crua de fornecedor no checkout.
- **CA-WEB-007** — Pedido sem estoque não é criado, não baixa saldo e não dispara confirmação; cancelamento e devolução aprovada devolvem estoque por movimento compensatório.
- **CA-WEB-004** — O frontend não contém chave de API, token de cartão, URL de gateway nem segredo de conector.
- **CA-WEB-005** — Pedido sem estoque disponível não é criado e não gera cobrança.
- **CA-WEB-006** — Todo disparo de e-mail do checkout aparece com `trace_id` rastreável no pedido.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `email.send` | Confirmação de pedido e acompanhamento | Demo determinística do Core (echo), não é envio real |
| `payment.charge` | Cobrança do checkout | A homologar com documentação oficial |
| `payment.refund` | Estorno de devoluções | A homologar com documentação oficial |
| `shipping.quote` | Cotação de frete | A homologar com documentação oficial |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).
> `payment.charge`, `payment.refund` e `shipping.quote` são bloqueados antes de
> qualquer leitura de corpo, sem chamar o Core, sem gravar `executions` e sem
> alterar estado. Somente `email.send` (demo determinística) é executado, para
> confirmar o pedido. Nenhum pedido é marcado como pago e nenhuma cobrança,
> estorno ou cotação externa é realizada.

## 6. Estado

Fatia vertical implementada em `backend/` e `frontend/`. Banco próprio
`aplicom_webnetshop` com RLS por tenant; interface em APLICOM Vision; aviso
permanente de homologação nas telas. Ver `backend/README.md`,
`frontend/README.md` e o `GUIA_EXECUCAO.md` para comandos e portas.
