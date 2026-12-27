# AGENTS — @aplicom/core (aplicom-core)

## 1. Papel do pacote
Motor central (funções): identidade, PDP, catálogo, conectores, execução e auditoria.
Serviço HTTP sobre o `node:http` nativo (sem framework externo); guarda segredos e é a única fronteira de execução de capacidade.

## 2. Fronteira
- Entra: API do Core, schema/migrações Drizzle, autenticação/JWKS, PDP, catálogo, execução/idempotência/outbox, conectores e auditoria.
- Não entra: regra de domínio de app, UI, segredos em arquivo, acesso de app ao banco do Core, bypass de RLS em runtime.

## 3. Comandos
Diretório: `D:\Aplicom\Aplicom ERL\aplicom-core`
- `npm run dev` — `tsx watch src/main.ts`.
- `npm run build` — `tsc -p tsconfig.json`.
- `npm test` — `vitest run` (requer PostgreSQL, roles e migrações; ver `.env.example`).
- `npm run test:watch` — `vitest`.
- `npm run db:bootstrap` / `npm run db:generate` / `npm run db:migrate` — scripts Drizzle/bootstrap.

## 4. Armadilhas conhecidas
- `DATABASE_URL` usa role `aplicom_app` (sem BYPASSRLS); `DATABASE_ADMIN_URL`/bootstrap são restritos (DECLARADO em `.env.example`/README).
- Testes truncam tabelas (`resetDb`); nunca apontar para produção (DECLARADO no GUIA).
- `PORT` padrão 3000 (`.env.example`); segredos JWT/cofre obrigatórios fora de dev conforme env.
- Estado do catálogo executável no DB real é DESCONHECIDO neste ambiente.

## 5. Estado atual
- VERIFICADO (2026-12-17, nesta sessão): `npm run build` passou.
- VERIFICADO (2026-12-17, nesta sessão): `npm test` passou (14 arquivos, 52 testes; inclui e2e/fase1.test.ts na suíte executada).
- DESCONHECIDO: estado do catálogo executável/publicação no DB de ambiente real.

Revisado em: 2026-12-17