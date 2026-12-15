# AGENTS — APLICOM IAVENDAI (iavendai)

## 1. Papel do pacote
Aplicativo `APLICOM_IAVENDAI` (Gestão empresarial): ERP empresarial.
Monorepo `backend/` (API/domínio, banco próprio) + `frontend/` (UI APLICOM_V1).

## 2. Fronteira
- Entra: plano de contas, lançamentos, inventário, centros de custo, conciliação, fechamento e relatórios.
- Não entra: fornecedor externo direto, credencial no repo/front, import de código de outro app, regra no Core/base, CSS local/`style=`/classes fora de `cm-*`.

## 3. Comandos
Backend (`D:\Aplicom\Aplicom ERL\iavendai\backend`): `npm run dev` | `npm run build` | `npm run start` | `npm test` | `npm run db:bootstrap` | `npm run db:migrate`.
Frontend (`D:\Aplicom\Aplicom ERL\iavendai\frontend`): `npm run dev` | `npm run build` | `npm run preview` | `npm run typecheck` | `npm test` | `npm run validar`.

## 4. Armadilhas conhecidas
- `.env.example` presente em be/fe (VERIFICADO). Porta BE `3008`; DB `aplicom_iavendai`, role `iavendai_app` sem `BYPASSRLS` (DECLARADO).
- Capacidades a homologar devem falhar fechado (`403 CAPABILITY_NOT_PUBLISHED`) antes de efeito (DECLARADO no padrão; confirmar por rota no SPEC ao alterar).
- E2E/testes usam cluster real e truncam tabelas — nunca produção/paralelo.

## 5. Estado atual
- VERIFICADO (2026-12-15): `package.json` be/fe e `.env.example` be/fe lidos; `backend/node_modules` e `frontend/node_modules` existem.
- DESCONHECIDO: testes/build não executados nesta sessão para este app.

Revisado em: 2026-12-15