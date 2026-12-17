# Linha de base da validação (29/11/2026)

Valores registrados no `PROTOCOLO_OPERACIONAL.md` §7.2 após a revalidação P3.
**São referência, não verdade presente** — reconfirme na execução e classifique como
`DECLARADO` até observar a saída.

## Contagens

| Pacote | Testes |
|---|---|
| `@aplicom/base` | 23/23 |
| `@aplicom/back` | 6/6 + validador aprovado |
| `@aplicom/vision` | 30/30 + validador aprovado |
| `@aplicom/core` | 84/84 (36 E2E) |
| RCAFácil | 12/12 + 35/35 |
| CLASSIXMAIL | 57/57 + 44/44 |
| CLASSIXPAY | 13/13 + 48/48 |
| CONVENS | 10/10 + 48/48 |
| CLASSIXQUESTY | 10/10 + 48/48 |
| CLASSIXPRESTO | 11/11 + 50/50 |
| OFICINA | 12/12 + 45/45 |
| IAVENDAI | 12/12 + 53/53 |
| WEBNETSHOP | 12/12 + 53/53 |
| ENTREGAS | 12/12 + 52/52 |
| AIDIA | 8/8 + 10/10 |
| ERLy | 30/30 + 34/34 |
| APLICOM CLINIC | sem suíte nesta fatia (12º app registrado, sem implementação) |

Formato `backend + frontend`. Total declarado: **94 etapas, 0 falhas**.

`@aplicom/fiscaly` não tem banco nem HTTP e fica fora dessa contagem: valida
isolado com `node --test` (28/28) e `node bin/validar.js` (14 grupos, 113 campos,
9 domínios, 3 normalizações) dentro de `aplicom-fiscaly/`.

## Ambiente

```powershell
$env:APP_ENV='development'
$env:DATABASE_URL='postgres://aplicom_app:dev@127.0.0.1:55432/aplicom'
$env:DATABASE_ADMIN_URL='postgres://aplicom_operator:dev@127.0.0.1:55432/aplicom'
$env:SECRETS_ENCRYPTION_KEY='MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY='
$env:JWT_ISSUER='aplicom'
$env:JWT_AUDIENCE='aplicom-core'
```

Usuário de teste: `usuario@empresa-a.com` / `senha-teste`, MFA ativo.
Tokens: `issuer=aplicom`, `audience=aplicom-core`, `RS256`, `scope=full`.

## Portas conhecidas

| Contexto | Core | App/backend |
|---|---|---|
| RCAFácil (frontend E2E) | 55435 | 55436 |
| CLASSIXMAIL | 55439 | 55440 |
| CLASSIXPAY | 55443 | 55444 |
| CONVENS | 55447 | 55448 |
| CLASSIXQUESTY | 55451 | 55452 |
| CLASSIXPRESTO (backend) | 55453 | — |
| WEBNETSHOP (backend) | 55465 | 3009 |
| WEBNETSHOP (frontend) | 55467 | 55468 |
| ENTREGAS (backend) | 55469 | 3010 |
| ENTREGAS (frontend) | 55471 | 55472 |
| AIDIA (E2E) | 55470 | 3011 |
| ERLy (backend E2E) | 55473 | 3012 |
| ERLy (frontend E2E) | 55465 | 55466 |

Conflito aparente: o E2E do frontend da ERLy usa Core em `55465`, a mesma porta de Core do
backend do WEBNETSHOP. Confirme no `README.md`/`SPEC.md` da fatia antes de subir — suítes usam
o mesmo cluster e não podem rodar juntas.

## Integridade do OpenAPI

As duas cópias ficam em:

```text
aplicom/openapi/applicom-core.v2.yaml
aplicom-core/openapi/applicom-core.v2.yaml
```

Critério de aprovação: **as duas iguais entre si**, não um hash fixo decorado.

```powershell
Get-FileHash -Algorithm SHA256 -Path @(
  'D:\Aplicom\Aplicom ERL\aplicom\openapi\applicom-core.v2.yaml',
  'D:\Aplicom\Aplicom ERL\aplicom-core\openapi\applicom-core.v2.yaml'
) | Format-Table Hash, Path -AutoSize
```

Valor observado em 10/12/2026 (ambas as cópias, 14.207 bytes):

```text
3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24DDB35369F217
```

O `PROTOCOLO_OPERACIONAL.md` §6.4 registra esse mesmo hash **truncado em 12 caracteres**
(`...1905FC9B5C24`), o que não é um SHA-256 válido. Use o valor completo acima ou recalcule;
não trate o valor do documento como referência.

O hash anterior citado no §7.2 (`23C69B81...0CD2F2AE`) corresponde a uma versão antiga do
contrato e não deve ser usado como expectativa atual.


## Comandos por pacote

- Base, Back, Vision, Core: `node $npm run build` e `node $npm test`; Vision e Back têm `node $npm run validar`.
- Fiscaly: sem build e sem `npm install`; `node --test` e `node bin/validar.js` dentro do pacote.
- Aplicativos: sequência em `../SKILL.md` §4.

`npm` = `C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js`.
