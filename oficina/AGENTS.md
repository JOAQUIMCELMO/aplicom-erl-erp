# AGENTS — APLICOM OFICINA (oficina)

## 1. Papel do pacote
Aplicativo `APLICOM_OFICINA` (Gestão especializada): gestão de oficinas.
Monorepo `backend/` (API/domínio, banco próprio) + `frontend/` (UI APLICOM_V1).

## 2. Fronteira
- Entra: ordens de serviço, veículos, peças, mão de obra, agendamento, inspeções e orçamentos.
- Não entra: fornecedor externo direto, credencial no repo/front, import de código de outro app, regra no Core/base, CSS local/`style=`/classes fora de `cm-*`.

## 3. Comandos
Backend (`D:\Aplicom\Aplicom ERL\oficina\backend`): `npm run dev` | `npm run build` | `npm run start` | `npm test` | `npm run db:bootstrap` | `npm run db:migrate`.
Frontend (`D:\Aplicom\Aplicom ERL\oficina\frontend`): `npm run dev` | `npm run build` | `npm run preview` | `npm run typecheck` | `npm test` | `npm run validar`.

## 4. Armadilhas conhecidas
- `.env.example` presente em be/fe (VERIFICADO). Porta BE `3007`; DB `aplicom_oficina`, role `oficina_app` sem `BYPASSRLS` (DECLARADO).
- `vehicle.data_query` e `fiscal.document_process` a homologar (D17): `403 CAPABILITY_NOT_PUBLISHED` antes de efeito (DECLARADO README).
- E2E/testes usam cluster real e truncam tabelas — nunca produção/paralelo.

## 5. Estado atual
- VERIFICADO (2026-12-15): `package.json` be/fe e `.env.example` be/fe lidos; `backend/node_modules` e `frontend/node_modules` existem.
- DESCONHECIDO: testes/build não executados nesta sessão para este app.

Revisado em: 2026-12-15