# AGENTS — APLICOM CONVENS (convens)

## 1. Papel do pacote
Aplicativo `APLICOM_CONVENS` (Relacionamento com o cliente): CRM/comunicação com clientes e empresas compradoras.
Monorepo `backend/` (API/domínio, banco próprio) + `frontend/` (UI APLICOM_V1).

## 2. Fronteira
- Entra: contatos/consentimento, conversas/atendimento/tags, catálogo conversacional e pedidos originados da conversa.
- Não entra: provedor WhatsApp/gateway/Bolten direto, token/PAN/CVV/segredo no repo/front, acesso ao banco do Core, regra no Core/base, CSS local/`style=`/classes fora de `cm-*`.

## 3. Comandos
Backend (`D:\Aplicom\Aplicom ERL\convens\backend`): `npm run dev` | `npm run build` | `npm run start` | `npm test` | `npm run db:bootstrap` | `npm run db:migrate`.
Frontend (`D:\Aplicom\Aplicom ERL\convens\frontend`): `npm run dev` | `npm run build` | `npm run preview` | `npm run typecheck` | `npm test` | `npm run validar`.

## 4. Armadilhas conhecidas
- `.env.example` presente em be/fe (VERIFICADO). Porta BE `3004`; DB `aplicom_convens`, role `convens_app` sem `BYPASSRLS` (DECLARADO).
- `whatsapp.send`, `payment.charge` e integração “tipo Bolten” a homologar (D17): `403 CAPABILITY_NOT_PUBLISHED` antes de efeito; sem webhook (DECLARADO).
- `email.send` é a única capacidade executável real (demo determinística do Core); vínculo RCAFácil é só metadado (DECLARADO).

## 5. Estado atual
- VERIFICADO (2026-12-15): `package.json` be/fe e `.env.example` be/fe lidos; `backend/node_modules` e `frontend/node_modules` existem.
- DESCONHECIDO: testes/build não executados nesta sessão para este app.

Revisado em: 2026-12-15