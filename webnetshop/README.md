# WEBNETSHOP

- **Nome oficial:** WEBNETSHOP
- **Família:** Comércio eletrônico
- **Finalidade:** Plataforma de comércio eletrônico
- **Código de aplicativo:** `WEBNETSHOP`
- **Repositório:** `webnetshop/`
- **Pacotes:** `@aplicom/webnetshop-backend` e `@aplicom/webnetshop-frontend`

Especificação completa: [`SPEC.md`](./SPEC.md).

O nome oficial não usa o prefixo APLICOM, conforme definido. Este aplicativo é
externo ao APLICOM Core. Regras de catálogo, carrinho e checkout ficam em
`backend/`; a interface consome apenas `@aplicom/vision`; capacidades universais
passam pelo Core via `@aplicom/base`. Nenhum fornecedor é acessado diretamente e
nenhuma credencial existe no navegador.

## Domínio implementado

- Categorias, produtos com publicação controlada, variantes com estoque e preços
  com vigência; apenas produto publicado e preço vigente entram no checkout.
- Carrinho persistido por sessão, com recálculo de preço e disponibilidade antes
  do checkout.
- Checkout atômico com `UNIQUE(tenant_id, idempotency_key)`: pedido único, preço
  travado, estoque baixado com `FOR UPDATE` e nenhum saldo negativo. O pedido nasce
  `pending_payment`; replay da mesma chave devolve o pedido original sem segunda
  baixa e sem segundo e-mail.
- Cancelamento e devolução aprovada devolvem estoque por movimento compensatório
  append-only.
- Opções de entrega cadastradas pelo próprio tenant — sem transportadora, URL ou
  token — e relatórios de venda por período, produto e canal.
- Confirmação de pedido exclusivamente por `email.send` (demo determinística do
  Core), com `execution_id`/`trace_id` gravados na notificação.

## Homologação (fail-closed)

`payment.charge`, `payment.refund` e `shipping.quote` continuam **a homologar**:
as rotas devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem
chamar o Core, sem gravar `executions`, sem estoque, sem pedido e sem mudar
status — inclusive com campos falsos de credencial no payload. Nenhuma cobrança
é feita, nenhum estorno é executado, nenhuma cotação externa é solicitada e
nenhum pedido é marcado como pago.

## Execução

Cluster PostgreSQL isolado na porta `55432`. Banco `aplicom_webnetshop`, role
`webnetshop_app` sem `BYPASSRLS` e tabela `webnetshop_schema_migrations`. Portas de
teste: Core `55465`/`55467`, backend `55468`; o backend de testes E2E usa a
porta `3009`.

```powershell
# backend
cd webnetshop\backend
npm install
npm run db:bootstrap
npm run db:migrate
npm run build
npm test

# frontend
cd webnetshop\frontend
npm install
npm run validar
npm run typecheck
npm run build
npm test
```

Validação final: backend **12/12 E2E** com Core real e frontend **47/47** (46
unitários e 1 E2E real), `typecheck`/`build` aprovados e APLICOM Vision com
0 violações e 0 não verificáveis. A cadeia completa fechou em **80 etapas,
0 falhas** com a inclusão da APLICOM ENTREGAS, com as duas cópias do OpenAPI
idênticas.

As suítes truncam tabelas e usam apenas o cluster isolado. **Nunca** aponte para
produção. Detalhes completos em [`../GUIA_EXECUCAO.md`](../GUIA_EXECUCAO.md) e
[`frontend/README.md`](./frontend/README.md).
