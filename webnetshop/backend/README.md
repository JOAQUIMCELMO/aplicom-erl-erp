# WEBNETSHOP — backend

Pacote `@aplicom/webnetshop-backend`. Domínio de comércio eletrônico com banco
próprio `aplicom_webnetshop`, role `webnetshop_app` sem `BYPASSRLS`, RLS por
tenant e migrações versionadas em `drizzle/0000_init.sql` (tabela
`webnetshop_schema_migrations`). Prefixo `/api/v1/webnetshop`.

## Fronteira

Ficam aqui: categorias, produtos com publicação controlada, variantes com
estoque, preços com vigência, carrinho por sessão, checkout idempotente,
pedidos, cancelamento, devoluções, opções de entrega locais e relatórios de
venda. Identidade, autorização, capacidades, segredos, idempotência de
integração, auditoria, medição e quota ficam no APLICOM Core.

CLASSIXPAY, APLICOM ENTREGAS, CLASSIXMAIL e CONVENS são apenas metadado ou
capacidade via Core: nenhum código de outro aplicativo é importado. Nenhuma URL
de gateway/transportadora, token de cartão, chave de API ou webhook é
registrado.

## Regras de domínio

- Códigos de categoria/produto/opção de entrega e SKU são únicos por tenant;
  violações de unique index viram `409 CODE_CONFLICT`.
- Só produto `published` entra no carrinho e no checkout. No checkout o preço é
  recalculado pela vigência, nunca copiado do carrinho.
- `UNIQUE(tenant_id, idempotency_key)` em `orders` garante pedido único. O
  estoque é lido com `SELECT ... FOR UPDATE`, nunca fica negativo e a baixa,
  itens, movimento de estoque e notificação são gravados na mesma transação.
- O pedido nasce `pending_payment`: nenhum status de "pago" é inventado.
  Replay da mesma chave devolve o pedido original sem segunda baixa e sem
  segundo e-mail.
- Cancelamento e devolução aprovada devolvem estoque por `stock_movements`
  append-only. Linhas de pedido, notificações, movimentos e eventos também são
  append-only no banco.
- Relatórios derivam apenas dos pedidos não cancelados do tenant, agrupados por
  dia, canal ou produto.

## Homologação (fail-closed)

`payment.charge`, `payment.refund` e `shipping.quote` não estão no catálogo
executável da base. As rotas correspondentes chamam `exigirHomologacao()` antes
de validar parâmetros ou corpo e devolvem `403 CAPABILITY_NOT_PUBLISHED` com
`details.capability`. Não há chamada ao Core, gravação em `executions`, pedido,
estoque, cobrança, estorno, cotação externa ou mudança de status — inclusive
quando o payload contém campos falsos de credencial.

A única integração executada é `email.send` (demo determinística do Core) na
confirmação do pedido, com chave `webnetshop-pedido-<id>-confirm`, gravando
`execution_id`/`trace_id` em `notifications`.

## COLOR STUDIO

As rotas `GET`, `PUT` e `DELETE /api/v1/webnetshop/visual-preferences` resolvem,
salvam e restauram a preferência visual na tabela `visual_preferences`, criada em
`drizzle/0001_preferencias_visuais.sql` com RLS `ENABLE`/`FORCE` e política
fail-closed por `tenant_id`. O corpo informa somente `{ ambiente, modo }`; tenant,
aplicativo e sujeito vêm do token. A precedência é
**aplicativo > empresa > usuário > padrão oficial**. Somente `email.send` e essas
preferências locais são gravadas neste aplicativo.

## Execução

```powershell
$env:APP_ENV = 'development'
$env:WEBNETSHOP_DATABASE_URL = 'postgres://webnetshop_app:dev@127.0.0.1:55432/aplicom_webnetshop'
$env:WEBNETSHOP_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_webnetshop'
$env:WEBNETSHOP_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_webnetshop'
$env:WEBNETSHOP_APP_PASSWORD = 'dev'
$env:APLICOM_CLIENT_ID = 'webnetshop.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'

npm install
npm run db:bootstrap
npm run db:migrate
npm run build
npm test
```

A suíte sobe o Core real na porta `55465` e o backend na `3009`. Use apenas o
cluster isolado na porta `55432`; as suítes truncam tabelas. **Nunca** aponte
para produção.

## Inventário de rotas

Rotas registradas no backend (prefixo do aplicativo omitido; `/health` é público).

| Método | Rota |
|---|---|
| DELETE | `/visual-preferences` |
| GET | `/carts/:id` |
| GET | `/categories` |
| GET | `/health` |
| GET | `/orders/:id` |
| GET | `/orders` |
| GET | `/prices` |
| GET | `/products` |
| GET | `/reports/sales` |
| GET | `/shipping-options` |
| GET | `/variants` |
| GET | `/visual-preferences` |
| POST | `/carts/:id/items` |
| POST | `/carts` |
| POST | `/categories` |
| POST | `/checkout` |
| POST | `/orders/:id/cancel` |
| POST | `/payments/charge` |
| POST | `/payments/refund` |
| POST | `/prices` |
| POST | `/products/:id/publish` |
| POST | `/products` |
| POST | `/returns/:id/approve` |
| POST | `/returns` |
| POST | `/shipping-options` |
| POST | `/shipping/quotes` |
| POST | `/variants` |
| PUT | `/visual-preferences` |
