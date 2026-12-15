# AGENTS — APLICOM ERLy (erly)

## 1. Papel do pacote
Aplicativo `APLICOM_ERLY` (Inteligência artificial): agente do ecossistema e manual de uso vivo.
Monorepo `backend/` (API/domínio, banco próprio) + `frontend/` (UI APLICOM_V1).

## 2. Fronteira
- Entra: conversa determinística sobre docs oficiais, prompts versionados, contexto do tenant, avaliação/privacidade e painel de homologação.
- Não entra: provedor de IA/chave no repo/front, resposta sem fundamento documental, regra no Core/base, CSS local/`style=`/classes fora de `cm-*`.

## 3. Comandos
Backend (`D:\Aplicom\Aplicom ERL\erly\backend`): `npm run dev` | `npm run build` | `npm run start` | `npm test` | `npm run db:bootstrap` | `npm run db:migrate`.
Frontend (`D:\Aplicom\Aplicom ERL\erly\frontend`): `npm run dev` | `npm run build` | `npm run preview` | `npm run typecheck` | `npm test` | `npm run validar`.

## 4. Armadilhas conhecidas
- `.env.example` ausente no backend; presente no frontend (VERIFICADO). Porta BE `3012` (DECLARADO em `backend/src/config.ts`).
- `ai.completion`, `embedding.create`, `moderation.check` a homologar: `403 CAPABILITY_NOT_PUBLISHED` antes de efeito (DECLARADO README/SPEC).
- `email.send` é demo determinística do Core (DECLARADO). Testes truncam/isolam dados — nunca produção.

## 5. Estado atual
- VERIFICADO (2026-12-15): `package.json` be/fe e `frontend/.env.example` lidos; `backend/src/config.ts` lido; `backend/node_modules` e `frontend/node_modules` existem.
- DESCONHECIDO: testes/build não executados nesta sessão para este app.

Revisado em: 2026-12-15