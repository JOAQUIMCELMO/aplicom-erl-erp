---
name: Cadeia de validação APLICOM
description: Executar e interpretar a validação do ecossistema APLICOM (6 Base e as 12 aplicações filhas — 11 com suíte e APLICOM CLINIC registrado sem suíte) com npm portátil e PostgreSQL isolado. Use antes de commit, push, fechamento de fatia, ou quando precisar confirmar contagens de teste e integridade do OpenAPI.
---

Valida o ecossistema inteiro em ordem de dependência. Só faz sentido depois de uma
mudança que atravessa pacotes; para um único app, rode apenas a fatia dele.

## Regras duras

1. **Nunca afirme que rodou sem ter rodado.** Relate como `VERIFICADO` só o que produziu saída observável.
2. **Contagem diferente da linha de base é achado, não erro de arredondamento.** Pare e reporte; não "ajuste" a expectativa.
3. **Suítes E2E truncam tabelas** (`resetDb()`, `resetRcafacilDb()`). Rode em sequência e **nunca** contra banco de produção.
4. **Duas falhas idênticas seguidas = pare** (protocolo `PPPP`). Diagnostique antes da terceira execução.
5. **Sem autorização explícita**, não instale dependências, não crie banco e não altere arquivos.

## 1. Preflight

O ambiente desta máquina tem três armadilhas fixas. Confirme antes de qualquer build:

```powershell
# npm global está corrompido: use o portátil
Test-Path 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js'

# psql não está no PATH
Test-Path 'C:\Program Files\PostgreSQL\17\bin\psql.exe'

# cluster isolado na porta 55432
& 'C:\Program Files\PostgreSQL\17\bin\pg_isready.exe' -h 127.0.0.1 -p 55432
```

Se o cluster não estiver de pé, suba-o conforme `PROTOCOLO_OPERACIONAL.md` §6.1 — não aponte para o cluster padrão de `C:\Program Files\PostgreSQL\17\data`.

Defina o npm uma vez por sessão:

```powershell
$npm = 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js'
```

## 2. Ordem oficial

A cadeia respeita a dependência entre pacotes. Não paralelize; a ordem é a garantia.

```text
aplicom/ (@aplicom/base)  →  aplicom-back/  →  aplicom-vision/
        →  aplicom-core/  →  12 aplicações filhas (11 com backend/frontend; Clinic registrado sem suíte; AIDIA é a 6ª Base, não aplicação)
```

Base primeiro. Se a base quebra, nada abaixo é conclusivo — pare ali.

`aplicom-fiscaly/` não entra nesta cadeia enquanto nenhum aplicativo o consumir:
valida-se isolado com `node --test` e `node bin/validar.js` dentro do próprio pacote.

## 3. Script oficial da cadeia

O caminho documentado é:

```text
C:\Users\joaqu\AppData\Local\Temp\opencode\validar-cadeia-v9.ps1
```

**Estado em 10/12/2026: o arquivo não existe nesse caminho nem em `D:\Aplicom`.**
Confirme antes de prometer "94 etapas":

```powershell
Test-Path 'C:\Users\joaqu\AppData\Local\Temp\opencode\validar-cadeia-v9.ps1'
```

- **Se existir:** rode-o e use a saída dele como evidência da cadeia.
- **Se não existir:** execute pacote a pacote conforme §4 e registre a contagem real. **Não** reporte "94 etapas, 0 falhas" por herança de documento — isso é `DECLARADO`, não `VERIFICADO`.

## 4. Execução por pacote

Backend de aplicativo (padrão):

```powershell
cd 'D:\Aplicom\Aplicom ERL\<app>\backend'
$env:APP_ENV = 'development'
$env:<APP>_DATABASE_URL       = 'postgres://<app>_app:dev@127.0.0.1:55432/aplicom_<app>'
$env:<APP>_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_<app>'
$env:<APP>_BOOTSTRAP_URL      = 'postgres://postgres@127.0.0.1:55432/aplicom_<app>'
$env:APLICOM_CORE_URL         = 'http://127.0.0.1:3000'
$env:APLICOM_CLIENT_ID        = '<app>.empresa-a'
$env:APLICOM_CLIENT_SECRET    = 'segredo-teste'

node $npm run db:bootstrap
node $npm run db:migrate
node $npm run build
node $npm test
```

Frontend de aplicativo:

```powershell
cd 'D:\Aplicom\Aplicom ERL\<app>\frontend'
node $npm run validar      # APLICOM_V1, 17 regras; violação encerra com 1
node $npm run typecheck
node $npm run build
node $npm test
```

Componentes da Base usam a mesma sequência, com `aplicom-core` exigindo as variáveis de `references/linha-de-base.md`.

## 5. Fechamento

Considere validado apenas quando:

- cada pacote tem contagem `aprovados/total` observada;
- as duas cópias do OpenAPI são idênticas (compare por hash, não por leitura);
- `npm audit --audit-level=low` não aponta vulnerabilidade nos pacotes do workspace;
- divergência de contagem, porta ou hash foi declarada com evidência.

Contagens esperadas, portas e variáveis: `references/linha-de-base.md`.

## 6. Relatório

Use o vocabulário do protocolo: `VERIFICADO`, `DECLARADO`, `INFERIDO`, `DESCONHECIDO`.
Severidade de risco: `CRÍTICO`, `ALTO`, `MODERADO`, `BAIXO`, `INFORMATIVO`.
A conclusão técnica não substitui a aprovação do responsável.
