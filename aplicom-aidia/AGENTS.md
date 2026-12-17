# AGENTS — APLICOM AIDIA (aplicom-aidia)

## 1. Papel do pacote
Serviço universal `APLICOM_AIDIA` (governança de IA): planos, cotas, eval e controle de consumo.
Não é aplicativo: a base registra a AIDIA em `ORQUESTRADORES` com o tipo `governanca_ia`.
Monorepo com `backend/` (API/domínio) e `frontend/` (UI APLICOM_V1); sem provedor/chave de IA.
O Core continua sendo o único executor, guardião de segredos e fonte de custo; o estado é
global para catálogos/políticas e escopado por `tenant + app + projeto` para consumo.

## 2. Fronteira
- Entra: backend em `/api/v1/aidia` (planos, assinatura, cotas, consumo, avisos, guard/políticas/limites/evals/finops/protocolos, adaptador OpenAI não-streaming) + frontend (login/MFA Core, telas, estados bloqueados).
- Não entra: provedor/chave de IA, roteador/sync externo, cobrança real, MCP/desktop, CSS local/`style=`/classes fora de `cm-*`, segredo no navegador.

## 3. Comandos
Backend (`D:\Aplicom\Aplicom ERL\aplicom-aidia\backend`): `npm run dev` | `npm run build` | `npm run start` | `npm test` (vitest; inclui E2E) | `npm run db:bootstrap` | `npm run db:migrate`.
Frontend (`D:\Aplicom\Aplicom ERL\aplicom-aidia\frontend`): `npm run dev` | `npm run build` | `npm run preview` | `npm run typecheck` | `npm test` | `npm run validar`.

## 4. Armadilhas conhecidas
- `.env.example` ausente em be/fe (DESCONHECIDO como template versionado). BE vars declaradas no README: `AIDIA_DATABASE_URL/ADMIN_URL/BOOTSTRAP_URL/APP_PASSWORD`, `APLICOM_CORE_URL`, `APLICOM_CLIENT_ID/SECRET`; porta `3011` (DECLARADO).
- E2E depende de Core `127.0.0.1:55470` + DB `aplicom_aidia` no cluster `55432`; suítes truncam tabelas — nunca produção/paralelo.
- `ai.completion`, `embedding.create`, `payment.charge` devem falhar `403 CAPABILITY_NOT_PUBLISHED` antes de efeito (DECLARADO SPEC/README).

## 5. Estado atual
- VERIFICADO (2026-12-15): BE `npm run build` ok; `npx vitest run tests/unit` => 5 arquivos, 17 testes passaram.
- VERIFICADO (2026-12-15): FE `typecheck` ok; `npm test` => 4 arquivos, 22 testes passaram; `npm run validar` => APLICOM_V1 v1.0.0, 17 regras, 0 violações, 0 não verificáveis; `build` ok.
- DESCONHECIDO: E2E BE/fluxo integrado real não executado nesta sessão.

Revisado em: 2026-12-15