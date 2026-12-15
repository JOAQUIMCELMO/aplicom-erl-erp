# AGENTS — APLICOM CLASSIXQUESTY (classixquesty)

## 1. Papel do pacote
Aplicativo `APLICOM_CLASSIXQUESTY` (Serviços CLASSIX): pesquisas e formulários.
Monorepo `backend/` (API/domínio, banco próprio) + `frontend/` (UI APLICOM_V1).

## 2. Fronteira
- Entra: formulários, perguntas/lógica, respostas, anonimato, prazos e relatórios; convites/notificações via Core.
- Não entra: fornecedor externo direto, credencial no repo/front, regra no Core/base, CSS local/`style=`/classes fora de `cm-*`.

## 3. Comandos
Backend (`D:\Aplicom\Aplicom ERL\classixquesty\backend`): `npm run dev` | `npm run build` | `npm run start` | `npm test` | `npm run db:bootstrap` | `npm run db:migrate`.
Frontend (`D:\Aplicom\Aplicom ERL\classixquesty\frontend`): `npm run dev` | `npm run build` | `npm run preview` | `npm run typecheck` | `npm test` | `npm run validar`.

## 4. Armadilhas conhecidas
- `.env.example` presente em be/fe (VERIFICADO). Porta BE `3005`; DB `aplicom_classixquesty`, role `classixquesty_app` sem `BYPASSRLS` (DECLARADO).
- `survey.create` e `notification.push` a homologar (D17): bloqueio `403 CAPABILITY_NOT_PUBLISHED` antes de efeito (DECLARADO no README/SPEC).
- `email.send` é a única capacidade executável real (demo determinística do Core) (DECLARADO).

## 5. Estado atual
- VERIFICADO (2026-12-15): `package.json` be/fe e `.env.example` be/fe lidos; `backend/node_modules` e `frontend/node_modules` existem.
- DESCONHECIDO: testes/build não executados nesta sessão para este app.

Revisado em: 2026-12-15