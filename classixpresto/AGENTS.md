# AGENTS — APLICOM CLASSIXPRESTO (classixpresto)

## 1. Papel do pacote
Aplicativo `APLICOM_CLASSIXPRESTO` (Serviços CLASSIX): gestão de despesas.
Monorepo `backend/` (API/domínio, banco próprio) + `frontend/` (UI APLICOM_V1).

## 2. Fronteira
- Entra: despesas, alçadas, adiantamentos, fechamento/lotes contábeis e avisos; auth/capacidades pelo Core.
- Não entra: regra no Core/base, API de nota fiscal/banco direto, credencial fiscal/bancária/cartão no repo/front, CSS local/`style=`/classes fora de `cm-*`.

## 3. Comandos
Backend (`D:\Aplicom\Aplicom ERL\classixpresto\backend`): `npm run dev` | `npm run build` | `npm run start` | `npm test` | `npm run db:bootstrap` | `npm run db:migrate`.
Frontend (`D:\Aplicom\Aplicom ERL\classixpresto\frontend`): `npm run dev` | `npm run build` | `npm run preview` | `npm run typecheck` | `npm test` | `npm run validar`.

## 4. Armadilhas conhecidas
- `.env.example` presente em be/fe (VERIFICADO). Porta BE `3006`; DB `aplicom_classixpresto`, role `classixpresto_app` sem `BYPASSRLS` (DECLARADO).
- `fiscal.document_process` e `payment.refund` a homologar (D17): rotas devem devolver `403 CAPABILITY_NOT_PUBLISHED` antes de efeito (DECLARADO no README/SPEC).
- `email.send` é a única capacidade executável real (demo determinística do Core) (DECLARADO).

## 5. Estado atual
- VERIFICADO (2026-12-15): `package.json` be/fe e `.env.example` be/fe lidos; `backend/node_modules` e `frontend/node_modules` existem.
- DESCONHECIDO: testes/build não executados nesta sessão para este app.

Revisado em: 2026-12-15