# AGENTS — @aplicom/fiscaly (aplicom-fiscaly)

## 1. Papel do pacote
Orquestrador de norma fiscal: catálogos versionados, domínios fechados e validação determinística.
Biblioteca/CLI Node.js puro; não é aplicativo.

## 2. Fronteira
- Entra: catálogo (`catalogo/*.json`), decimal BigInt/half-up, carregamento fail-closed, validação de grupo/catálogo e CLI.
- Não entra: alíquota/CST/cClassTrib/CFOP/NCM vigente por tenant, certificado, CSC, SEFAZ, banco, HTTP, UI, segredo.

## 3. Comandos
Diretório: `D:\Aplicom\Aplicom ERL\aplicom-fiscaly`
- `npm test` — `node --test`.
- `npm run validar` — `node bin/validar.js` (valida integridade do catálogo).

## 4. Armadilhas conhecidas
- `catalogo/versoes.json` declara `homologado: false` (DECLARADO); valores fiscais externos exigem fonte e versão antes de entrar.
- Não inventar regra fiscal; usar `DESCONHECIDO`/pendência quando faltar NT ou schema oficial.
- Pacote JS puro (`type: module`, `engines >=20`); sem build step.

## 5. Estado atual
- VERIFICADO (2026-12-15, nesta sessão): `npm test` => 28 passaram, 0 falhas.
- VERIFICADO (2026-12-15, nesta sessão): `npm run validar` passou na validação consolidada anterior.
- DECLARADO: versão `0.1.0`; entrega limitada a estrutura, domínios, aritmética e validação determinística.

Revisado em: 2026-12-15