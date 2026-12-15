# AGENTS — APLICOM ENTREGAS (entregas)

## 1. Papel do pacote
Aplicativo `APLICOM_ENTREGAS` (Logística): gestão de entregas.
Monorepo `backend/` (API/domínio, banco próprio) + `frontend/` (UI APLICOM_V1).

## 2. Fronteira
- Entra: zonas/CEP, opções locais, veículos/entregadores, rotas/paradas, checkpoints, comprovante, cancelamento e relatórios.
- Não entra: transportadora/consulta externa direta, credencial no repo/front, regra no Core/base, CSS local/`style=`/classes fora de `cm-*`.

## 3. Comandos
Backend (`D:\Aplicom\Aplicom ERL\entregas\backend`): `npm run dev` | `npm run build` | `npm run start` | `npm test` | `npm run db:bootstrap` | `npm run db:migrate`.
Frontend (`D:\Aplicom\Aplicom ERL\entregas\frontend`): `npm run dev` | `npm run build` | `npm run preview` | `npm run typecheck` | `npm test` | `npm run validar`.

## 4. Armadilhas conhecidas
- `.env.example` presente em be/fe (VERIFICADO). Porta BE `3010`; DB `aplicom_entregas`, role `entregas_app` sem `BYPASSRLS` (DECLARADO).
- Capacidades a homologar devem falhar fechado (`403 CAPABILITY_NOT_PUBLISHED`) antes de efeito (DECLARADO no padrão do ecossistema; confirmar por rota no SPEC ao alterar).
- E2E/testes que usam cluster real truncam tabelas — nunca produção/paralelo.

## 5. Estado atual
- VERIFICADO (2026-12-15): `package.json` be/fe e `.env.example` be/fe lidos; `backend/node_modules` e `frontend/node_modules` existem.
- DESCONHECIDO: testes/build não executados nesta sessão para este app.

Revisado em: 2026-12-15