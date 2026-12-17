# AGENTS — @aplicom/back (aplicom-back)

## 1. Papel do pacote
Orquestrador de dados: publica padrão `APLICOM_DADOS_V1` (esquema, migração, RLS, repositório).
CLI/validador; não é aplicativo e não contém regra de negócio.

## 2. Fronteira
- Entra: `padrao/padrao.json`, modelo SQL de referência, validador (`bin/validar.js`) e testes do padrão.
- Não entra: tabelas de domínio de apps, dados de tenant, segredos, integrações externas, execução de migração em banco.

## 3. Comandos
Diretório: `D:\Aplicom\Aplicom ERL\aplicom-back`
- `npm test` — `node --test`.
- `npm run validar` — `node bin/validar.js padrao` (valida o modelo publicado).
- Validação de app (exemplo): `node bin/validar.js ..\classixpay\backend\drizzle` (executar no diretório do pacote). Para cobertura completa, validar também `..\aplicom-core\drizzle` e os `backend/drizzle` dos demais apps.

## 4. Armadilhas conhecidas
- `bin/validar.js` define `process.exitCode = 1` quando há violações ou quando o diretório não é verificável (VERIFICADO por leitura do código/commit `8994ad8`).
- Diretório sem SQL é “não verificável”, não “aprovado” (DECLARADO no README/SPEC).
- O validador é estático sobre arquivos SQL; não prova RLS em banco real.

## 5. Estado atual
- VERIFICADO (2026-12-15, nesta sessão): `npm test` => 6 passaram, 0 falhas.
- VERIFICADO: `npm run validar` (modelo `padrao/`) passou na validação consolidada anterior desta sessão.
- DECLARADO: padrão publicado `APLICOM_DADOS_V1` com 12 regras (DB-001..DB-012).

Revisado em: 2026-12-15