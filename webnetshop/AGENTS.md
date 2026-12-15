# AGENTS — WEBNETSHOP (webnetshop)

## 1. Papel do pacote
Aplicativo `WEBNETSHOP` (Comércio eletrônico): plataforma de comércio eletrônico.
Monorepo `backend/` (API/domínio, banco próprio) + `frontend/` (UI APLICOM_V1). Nome oficial sem prefixo APLICOM.

## 2. Fronteira
- Entra: catálogo/variantes/preços, carrinho, checkout idempotente, pedidos, devoluções, entrega local e relatórios.
- Não entra: gateway/transportadora direto, PAN/CVV/token/chave/webhook no repo/front, import de código de outro app, regra no Core/base, CSS local/`style=`/classes fora de `cm-*`.

## 3. Comandos
Backend (`D:\Aplicom\Aplicom ERL\webnetshop\backend`): `npm run dev` | `npm run build` | `npm run start` | `npm test` | `npm run db:bootstrap` | `npm run db:migrate`.
Frontend (`D:\Aplicom\Aplicom ERL\webnetshop\frontend`): `npm run dev` | `npm run build` | `npm run preview` | `npm run typecheck` | `npm test` | `npm run validar`.

## 4. Armadilhas conhecidas
- `.env.example` presente em be/fe (VERIFICADO). Porta BE `3009`; DB `aplicom_webnetshop`, role `webnetshop_app` sem `BYPASSRLS` (DECLARADO).
- `payment.charge`, `payment.refund`, `shipping.quote` a homologar (D17): `403 CAPABILITY_NOT_PUBLISHED` antes de efeito; pedido nasce `pending_payment` (DECLARADO).
- `email.send` é a única capacidade executável real (demo determinística do Core). Testes truncam tabelas — nunca produção.

## 5. Estado atual
- VERIFICADO (2026-12-15): `package.json` be/fe e `.env.example` be/fe lidos; `backend/node_modules` e `frontend/node_modules` existem.
- DESCONHECIDO: testes/build não executados nesta sessão para este app.

Revisado em: 2026-12-15