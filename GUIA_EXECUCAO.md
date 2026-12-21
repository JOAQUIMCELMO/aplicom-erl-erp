# Guia de execução — APLICOM Core (Fase 1)

Este guia cobre instalação, banco, migrações, testes e subida da API em uma máquina com
`npm` íntegro e PostgreSQL disponível. Todos os comandos usam o caminho real do workspace:
`D:\Aplicom\APLICOM ERL`.

> **Estado em 27/11/2026:** rename para APLICOM RCAFácil e fatias verticais do
> CLASSIXMAIL, CLASSIXPAY, CONVENS, CLASSIXQUESTY, CLASSIXPRESTO, OFICINA, IAVENDAI,
> WEBNETSHOP e APLICOM ENTREGAS validadas em toda a cadeia — base 20/20, Back 6/6,
> Vision 9/9, Core 84/84 (36 E2E), RCAFácil 10/10 e 30/30, CLASSIXMAIL 9/9 e 35/35,
> CLASSIXPAY 13/13 e 43/43, CONVENS 10/10 e 43/43, CLASSIXQUESTY 10/10 e 43/43,
> CLASSIXPRESTO 10/10 e 44/44, OFICINA 12/12 e 39/39, IAVENDAI 12/12 e 47/47,
> WEBNETSHOP 12/12 e 47/47 e APLICOM ENTREGAS 12/12 e 47/47, com PostgreSQL 17
> isolado na porta 55432. Builds, typechecks e validadores aprovados
> (80 etapas, 0 falhas); as duas cópias do OpenAPI permanecem idênticas. O
> `npm` global permanece corrompido nesta máquina; foi usado um npm portátil 10.9.2
> sem alterar a instalação do sistema.
> Detalhes no item 10.
>
> **Atualização após a ERLy-1 (27/11/2026):** a cadeia v9 passou a **94 etapas, 0
> falhas**, com base 21/21, AIDIA 8/8 no backend e 10/10 no frontend, ERLy 20/20
> no backend e 27/27 no frontend, validadores `APLICOM_DADOS_V1` e `APLICOM_V1`
> aprovados para a AIDIA e para a ERLy, auditoria npm com 0 vulnerabilidades nos
> novos pacotes e OpenAPI inalterado. Os números 80/20 abaixo descrevem a linha de
> base anterior; o estado vigente está no `PROTOCOLO_OPERACIONAL.md`.

## 1. Ordem dos pacotes

| Base / pacote | Papel |
|---|---|
| `aplicom/` | `@aplicom/base`: contratos, motor de regras universais e catálogo de aplicações. Compilar primeiro. |
| `aplicom-core/` | APLICOM Core (Base): funções: identidade, PDP, catálogo, conectores, execução e auditoria. Consome o motor da base. |
| APLICOM Vision | APLICOM Vision (Base): design e layout. Não participa da execução. |
| `aplicom-fiscaly/` | APLICOM Fiscaly (Base): norma fiscal, catálogos versionados e validação determinística. Não participa da execução nem da tela. |
| `aplicom-back/` | APLICOM Back (Base): padrão `APLICOM_DADOS_V1`, RLS e validador de migrações. Não é pré-requisito de execução do Core. |
| `aplicom-aidia/` | APLICOM AIDIA (Base): governança de IA, planos, cotas, avaliação e controle de consumo. Não guarda segredo de provedor nem executa capacidade. |

As aplicações filhas ficam fora da Base: `classixmail`, `classixpay`,
`classixpresto`, `classixquesty`, `oficina`, `rcafacil`, `webnetshop`,
`entregas`, `erly` (agente principal), `iavendai`, `convens` e `Clinic`.
Todas são filhas; não existe categoria "orquestrador". A AIDIA é a 6ª Base:
não guarda segredo, não escolhe provedor e não executa capacidade. ERLy é o
agente principal; os demais apps consomem só a fatia conversacional como
espelho/escopo, sem cópia de código.

No código de produção, os aplicativos consomem o Core por API e não importam o runtime do
Core. Os contratos publicados por `@aplicom/base` são a única interface compartilhada. Suítes
E2E podem subir o Core e o backend do aplicativo como bancada de testes; esse acoplamento é
exclusivo de teste e não entra no runtime nem no bundle do frontend.

## 2. Pré-requisitos

- Node 22 LTS e `npm` funcionando (`node -v`, `npm -v`). Se o npm global falhar com
  `Cannot find module './definitions.js'`, use o npm portátil do item 10.
- PostgreSQL 17 isolado, na porta `55432`, com suporte a RLS,
  `FORCE ROW LEVEL SECURITY` e `BYPASSRLS`. O cluster de validação fica em
  `C:\Users\joaqu\AppData\Local\Temp\opencode\pgdata`; nunca aponte estes comandos
  para uma instalação de produção.
- Acesso de superusuário para criar as roles lógicas e conceder `BYPASSRLS`.

## 3. Banco e roles

Como superusuário (`psql`), crie apenas o banco:

```sql
CREATE DATABASE aplicom;
```

As roles, senhas, heranças e o `BYPASSRLS` são criados pelo bootstrap privilegiado do Core:

```powershell
cd 'D:\Aplicom\APLICOM ERL\aplicom-core'
$env:DATABASE_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom'
npm run db:bootstrap
```

Em desenvolvimento as senhas padrão são `dev`. Em produção, defina
`APLICOM_APP_PASSWORD` e `APLICOM_OPERATOR_PASSWORD` (o bootstrap recusa o padrão quando
`APP_ENV=production`). Nunca use `DATABASE_BOOTSTRAP_URL` no runtime da API.

Conferência depois das migrações:

```sql
SELECT rolname, rolbypassrls FROM pg_roles
WHERE rolname IN ('aplicom_app', 'aplicom_operator', 'aplicom_runtime', 'aplicom_admin');
```

Resultado esperado: `aplicom_app = false`, `aplicom_operator = true`,
`aplicom_runtime = false` e `aplicom_admin = false`. `aplicom_app` e
`aplicom_runtime` são as identidades de tenant sob RLS; `aplicom_operator` é a
identidade de manutenção com `BYPASSRLS`; `aplicom_admin` tem grants amplos no
catálogo global, mas também sem `BYPASSRLS`. Se `aplicom_app` ou
`aplicom_runtime` ganhar `BYPASSRLS`, o RLS deixa de proteger os dados de tenant.

## 4. Instalação

PowerShell:

```powershell
cd 'D:\Aplicom\APLICOM ERL\aplicom'
npm install
npm run build

cd '..\aplicom-core'
npm install
```

O Core depende de `@aplicom/base` via `file:../aplicom`. O `exports` do
pacote aponta para `dist/`, por isso o `build` da base vem antes. Os testes do Core
usam um alias direto para `src/index.ts` e não exigem esse build. O pacote antigo
`@aplicom/contracts` foi removido e absorvido pela base.

Nesta máquina, substitua `npm` por:

```powershell
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install --no-audit --no-fund
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' run build
```

Os imports relativos de ambos os pacotes usam extensão `.js` porque `moduleResolution`
é `NodeNext`.

## 5. Variáveis de ambiente

O projeto **não carrega `.env` automaticamente** (não há `dotenv`). `.env.example` é uma
referência; exporte as variáveis no shell antes de rodar os comandos:

```powershell
$env:APP_ENV = 'development'
$env:DATABASE_URL = 'postgres://aplicom_app:dev@127.0.0.1:55432/aplicom'
$env:DATABASE_ADMIN_URL = 'postgres://aplicom_operator:dev@127.0.0.1:55432/aplicom'
$env:DATABASE_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom'
$env:APLICOM_APP_PASSWORD = 'dev'
$env:APLICOM_OPERATOR_PASSWORD = 'dev'
$env:JWT_ISSUER = 'aplicom'
$env:JWT_AUDIENCE = 'aplicom-core'
$env:PORT = '3000'
$env:AUDIT_RETENTION_DAYS = '1825'

$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$env:SECRETS_ENCRYPTION_KEY = [Convert]::ToBase64String($bytes)
```

Regras validadas na inicialização:

- `PORT`: inteiro de 1 a 65535; ausência usa 3000.
- `AUDIT_RETENTION_DAYS`: mínimo 1825 dias (D20); ausência usa 1825.
- Valor presente e inválido aborta a inicialização — nunca é "corrigido" silenciosamente.
- `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY`: em desenvolvimento, chaves RSA efêmeras são geradas
  com aviso; em produção são obrigatórias (PEM PKCS#8 e SPKI).
- `SECRETS_ENCRYPTION_KEY`: 32 bytes em Base64, usada para segredos de conectores e TOTP.
- `APLICOM_APP_PASSWORD` / `APLICOM_OPERATOR_PASSWORD`: obrigatórias em produção; o padrão
  `dev` só vale fora dela e apenas no bootstrap.
- `OUTBOX_PUBLISHER_URL` / `OUTBOX_PUBLISHER_SECRET`: opcionais. Sem URL, os eventos ficam
  `pending`; não há simulação de publicação.

## 6. DDL e migrações

A fonte única do schema é `aplicom-core/src/db/schema.ts`. A migração `drizzle/0000_sturdy_starfox.sql`
foi gerada do Drizzle e contém os `CREATE TYPE`/`CREATE TABLE`. As migrações `0001`–`0009`
são SQL artesanais (verificação de roles, grants, RLS, índices e ajustes). Em banco novo:

```powershell
cd 'D:\Aplicom\APLICOM ERL\aplicom-core'
npm run db:bootstrap   # uma vez, com DATABASE_BOOTSTRAP_URL de superusuário
npm run db:migrate     # com DATABASE_ADMIN_URL = aplicom_operator
```

`db:generate` lê o schema Drizzle e escreve `drizzle/0000_*.sql` (mais `drizzle/meta/`) com
as `CREATE TABLE`. Já existe um `0000` gerado e versionado; em banco novo ele é aplicado antes
de `0001`: tabelas → verificação das roles → grants/RLS → índices → ajustes 0006–0009.
A migração `0001` falha com mensagem explícita se `db:bootstrap` não tiver rodado.

`scripts/migrate.ts` usa a tabela de controle `aplicom_schema_migrations` e registra cada
arquivo `.sql` em uma transação própria, em ordem alfabética. Reexecutar `db:migrate` é
seguro: arquivos já registrados são ignorados. Em bancos criados antes desse controle, o
script registra um baseline das migrações `0000`–`0009` quando a coluna
`executions.capability_code` já existe. `db:bootstrap` continua idempotente. Para evolves
posteriores, gere um arquivo com número maior e aplique somente ele.

`db:migrate` usa `DATABASE_ADMIN_URL` (`aplicom_operator`). O runtime (`aplicom_app`) nunca
escreve catálogo global (D19).

## 7. Testes

```powershell
cd 'D:\Aplicom\APLICOM ERL\aplicom-core'
npm test
npm run build
```

- Vitest usa `tests/setup.ts` (chave determinística de teste), `fileParallelism: false` e
  alias para os contratos em `src`.
- `beforeAll` chama `resetDb()`, que **trunca catálogo e tabelas de tenant**. Nunca rode a
  suíte contra produção.
- A suíte E2E cobre autenticação, MFA, PDP, idempotência, outbox, auditoria, quota,
  contrato híbrido e versão do conector.
- Resultado obtido em 26/11/2026: **14 arquivos, 84 testes aprovados**, dos quais **36 E2E**.

Com o cluster isolado desta máquina:

```powershell
$env:APP_ENV = 'development'
$env:DATABASE_URL = 'postgres://aplicom_app:dev@127.0.0.1:55432/aplicom'
$env:DATABASE_ADMIN_URL = 'postgres://aplicom_operator:dev@127.0.0.1:55432/aplicom'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' test
```

## 8. Subir a API

```powershell
npm run dev
```

Verificações rápidas:

```powershell
curl http://127.0.0.1:3000/health
curl http://127.0.0.1:3000/.well-known/jwks.json
```

Somente no **banco de teste** (após a suíte popular o seed) é possível pedir token com
`client_id=rcafacil.empresa-a`, `classixmail.empresa-a`, `classixpay.empresa-a`,
`convens.empresa-a`, `classixquesty.empresa-a` ou `classixpresto.empresa-a`, com
`client_secret=segredo-teste`, em `POST /api/v1/auth/token`.
Em produção, tenants, apps, credenciais e catálogo são provisionados pela Admin ERL com a
role administrativa; credenciais de teste não devem existir.

## 9. Problemas comuns

| Sintoma | Causa provável |
|---|---|
| `Cannot find module './definitions.js'` (`@npmcli/config`) | npm corrompido; use o npm portátil do item 10 ou reinstale Node/npm. |
| `permission denied to create role` no `db:migrate` | Bootstrap não executado: as roles são criadas por `npm run db:bootstrap` com `DATABASE_BOOTSTRAP_URL` (superusuário); a migração `0001` apenas verifica se elas existem. |
| `relation "ix_revoked_jti_expires" already exists` | Migração `0008` antiga sem `IF NOT EXISTS` — já corrigida no arquivo versionado. |
| `CONNECTOR_UNAVAILABLE: Cofre de segredos não configurado` | `SECRETS_ENCRYPTION_KEY` ausente ou diferente de 32 bytes em Base64. |
| `JWT_PRIVATE_KEY e JWT_PUBLIC_KEY são obrigatórios em produção` | `APP_ENV=production` sem PEM; configure as chaves ou use `development`. |
| `PORT`/`AUDIT_RETENTION_DAYS` inválidos | Bootstrap rejeita zero, negativo, decimal ou fora da faixa. |
| Consulta de tenant vazia | Role runtime com `BYPASSRLS` ou contexto ausente fora de `tenantDb()`. |
| `PDP_DISAGREEMENT` com `message: "divergencia"` | Gatilho determinístico de homologação; desligado em produção. |
| Testes com erro de unicidade na segunda execução | `resetDb()` não rodou; use apenas banco de teste. |

## 10. Ambiente de validação usado nesta máquina

### npm portátil

O npm global 10.9.2 está corrompido (`@npmcli/config` sem `definitions.js`). Uma cópia íntegra
foi extraída em `C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable` a partir de
`https://registry.npmjs.org/npm/-/npm-10.9.2.tgz`. A instalação global do Node **não** foi
alterada. Use sempre:

```powershell
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' <comando>
```

### PostgreSQL isolado

O serviço `postgresql-x64-17` estava desabilitado e o cluster padrão (`C:\Program Files\PostgreSQL\17\data`)
apresentava arquivos ausentes em `base/1`. Para não alterar esse cluster, foi criado um cluster
temporário independente:

```powershell
$bin = 'C:\Program Files\PostgreSQL\17\bin'
$dados = 'C:\Users\joaqu\AppData\Local\Temp\opencode\pgdata'
& "$bin\pg_ctl.exe" -D $dados -l 'C:\Users\joaqu\AppData\Local\Temp\opencode\pg-fresh.log' -o '-p 55432 -k C:\Users\joaqu\AppData\Local\Temp\opencode' start
& "$bin\pg_ctl.exe" -D $dados stop -m fast
```

Roles e banco foram criados com `psql -U postgres` na porta 55432. O cluster é temporário e
pode ser apagado ao final da validação. Nunca aponte `DATABASE_URL` do Core para o cluster padrão
sem conferir as roles e o RLS.

## 11. Backend do APLICOM RCAFácil

O RCAFácil tem banco próprio (`aplicom_rca`) e role de runtime `rca_app`, sem `BYPASSRLS`.
Esses nomes, a tabela `rca_schema_migrations` e a credencial legada `rca.empresa-a` são
aliases de migração. O nome canônico é `APLICOM_RCAFACIL`. Nenhuma tabela do RCAFácil vive
no banco do Core.

```powershell
# uma vez, como superusuário
psql -h 127.0.0.1 -p 55432 -U postgres -c 'CREATE DATABASE aplicom_rca;'

cd 'D:\Aplicom\APLICOM ERL\rcafacil\backend'
npm install

$env:APP_ENV = 'development'
$env:RCAFACIL_DATABASE_URL = 'postgres://rca_app:dev@127.0.0.1:55432/aplicom_rca'
$env:RCAFACIL_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_rca'
$env:RCAFACIL_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_rca'
$env:APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:APLICOM_CLIENT_ID = 'rcafacil.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'

npm run db:bootstrap
npm run db:migrate
npm run build
npm test
```

A suíte sobe o Core real na porta 55433 e usa o banco Core em 55432. Por isso
as variáveis `DATABASE_URL`, `DATABASE_ADMIN_URL` e `SECRETS_ENCRYPTION_KEY` são
definidas em `rcafacil/backend/tests/setup.ts` e apontam para o cluster de teste.
**Nunca** aponte a suíte para banco de produção: `resetDb()` e `resetRcafacilDb()`
truncam tabelas.

Resultado obtido: **10/10 testes E2E aprovados**, incluindo envio de proposta
pelo Core com `execution_id`/`trace_id`, idempotência e isolamento entre tenants.
O contrato `ExecuteResponse` passou a incluir `execution_id` para atender ao
CA-RCAFACIL-003; as duas cópias do OpenAPI foram atualizadas. As rotas de leitura de
oportunidades e atividades foram revalidadas nessa execução.

## 12. Frontend do APLICOM RCAFácil e validação do padrão

O frontend não cria CSS: importa `theme.css` e `shell.css` do APLICOM Vision.
O arquivo `aplicom-vision.config.json` declara o uso observado e o verificador
compara com as 17 regras do padrão `APLICOM_V1`.

```powershell
cd 'D:\Aplicom\APLICOM ERL\aplicom-vision'
npm install
npm run build
npm test
npm run validar          # autoverificação do pacote

cd 'D:\Aplicom\APLICOM ERL\rcafacil\frontend'
npm install
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:55433'
$env:VITE_RCAFACIL_API_URL = 'http://127.0.0.1:55434'

npm run validar          # DENTRO DO PADRÃO; violação obrigatória encerra com 1
npm run typecheck
npm run build
npm test
npm run dev
```

A suíte do frontend sobe o Core na porta `55435` e o backend do RCAFácil na `55436`
(com `APLICOM_CORE_URL` apontando para `55435`). Ela faz login com MFA real e
percorre contatos, oportunidades, etapas, atividades, propostas, metas e
comissões por HTTP. **Nunca** aponte a suíte para produção: `resetDb()` e
`resetRcafacilDb()` truncam tabelas. Execute as suítes do Core, do backend e do
frontend em sequência — todas usam o mesmo cluster de teste na porta `55432`.

O validador não precisa de declaração cega para cor e classes: ele lê os dois
CSS do padrão importados por `main.ts`, resolve `visual.*`, `layout.*`,
`shellRegions.*` e `densities.*` dentro das interpolações e compara com o catálogo
publicado. Lista vazia continua sendo ausência de observação, nunca aprovação.

Resultado obtido: APLICOM Vision 9/9, frontends do RCAFácil 30/30, do CLASSIXMAIL
35/35, do CLASSIXPAY 43/43, do CONVENS 43/43, do CLASSIXQUESTY 43/43, do
CLASSIXPRESTO 44/44, da OFICINA 39/39, do IAVENDAI 47/47, da WEBNETSHOP 47/47 e
da APLICOM ENTREGAS 47/47, `typecheck`/`build` aprovados e `npm run validar` com
**0 violações e 0 não verificáveis** nos dez frontends da linha de base. O Core permanece 84/84, os
backends do RCAFácil, CLASSIXMAIL, CLASSIXPAY, CONVENS, CLASSIXQUESTY,
CLASSIXPRESTO, OFICINA, IAVENDAI, WEBNETSHOP e APLICOM ENTREGAS ficaram 10/10,
9/9, 13/13, 10/10, 10/10, 10/10, 12/12, 12/12, 12/12 e 12/12, e as duas cópias
do OpenAPI mantêm o mesmo hash SHA-256. A base APLICOM ficou 20/20.

## 13. APLICOM Back — validação das migrações

```powershell
cd 'D:\Aplicom\APLICOM ERL\aplicom-back'
npm test                                  # 6 testes, sem dependências externas
npm run validar                           # valida o modelo publicado em padrao/
node bin/validar.js ..\rcafacil\backend\drizzle
node bin/validar.js ..\classixmail\backend\drizzle
node bin/validar.js ..\classixpay\backend\drizzle
node bin/validar.js ..\convens\backend\drizzle
node bin/validar.js ..\classixquesty\backend\drizzle
node bin/validar.js ..\classixpresto\backend\drizzle
node bin/validar.js ..\iavendai\backend\drizzle
node bin/validar.js ..\webnetshop\backend\drizzle
node bin/validar.js ..\entregas\backend\drizzle
node bin/validar.js ..\aplicom-core\drizzle
```

O padrão `APLICOM_DADOS_V1` publica 12 regras em `padrao/padrao.json` e um modelo
executável em `padrao/modelo.tabela.v1.sql`. Tabelas globais do catálogo (sem
`tenant_id`) são distintas das tabelas sob RLS; `timestamp with time zone` é
aceito como equivalente a `timestamptz`. O validador aprovou o modelo e as
migrações do Core, do RCAFácil, do CLASSIXMAIL, do CLASSIXPAY, do CONVENS, do
CLASSIXQUESTY, do CLASSIXPRESTO, da OFICINA, do IAVENDAI, da WEBNETSHOP e da
APLICOM ENTREGAS sem violações; tabelas append-only sem `updated_at` geram apenas
recomendação. Diretório sem SQL é marcado como não verificável, nunca como
aprovado. O Back não cria tabelas de domínio dos aplicativos:
cada app mantém seu segundo backend e banco próprio.

O validador encerra com `exit 0` quando conforme e `exit 1` quando há violação ou
quando a pasta não é verificável (sem SQL); diretório não verificável não é
aprovado.

## 13.1 APLICOM Fiscaly — validação do catálogo

```powershell
cd 'D:\Aplicom\APLICOM ERL\aplicom-fiscaly'
npm test                                  # node --test
npm run validar                           # node bin/validar.js
```

Resultado esperado (VERIFICADO em 2026-12-15): `npm test` => 28/28; `npm run validar`
=> catálogo íntegro. O Fiscaly não participa da execução HTTP do Core.

## 14. APLICOM CLASSIXMAIL — backend e frontend

Segunda fatia vertical. Banco `aplicom_classixmail`, role `classixmail_app` sem
`BYPASSRLS`, tabela de controle `classixmail_schema_migrations` e credencial de
máquina `classixmail.empresa-a` registrada no seed de teste do Core. Nenhuma tabela
do app vive no banco do Core e nenhuma credencial de provedor aparece no navegador.

```powershell
psql -h 127.0.0.1 -p 55432 -U postgres -c 'CREATE DATABASE aplicom_classixmail;'

cd 'D:\Aplicom\APLICOM ERL\classixmail\backend'
npm install

$env:APP_ENV = 'development'
$env:CLASSIXMAIL_DATABASE_URL = 'postgres://classixmail_app:dev@127.0.0.1:55432/aplicom_classixmail'
$env:CLASSIXMAIL_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_classixmail'
$env:CLASSIXMAIL_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_classixmail'
$env:APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:APLICOM_CLIENT_ID = 'classixmail.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'

npm run db:bootstrap
npm run db:migrate
npm run build
npm test
```

A suíte do backend sobe o Core real na porta 55437 e aponta `APLICOM_CORE_URL`
para ela em `tests/setup.ts`. O seed do Core registra o app, o vínculo com os dois
tenants e a credencial de máquina `classixmail.empresa-a`. O CLASSIXMAIL **não
envia e não recebe e-mail para o usuário**: não há permissão, `appCapability` nem
quota de `email.send`; a credencial executa `email.inbox_sync` pela rota
`/api/v1/services/execute`. As rotas do arquivador validam o JWT pelo JWKS do
Core e `/health` é pública. `POST /email-accounts/:id/sync` exige pessoa
autenticada e só o dono sincroniza; enquanto a capacidade não for publicada, o
Core responde `403 CAPABILITY_NOT_PUBLISHED` e nada é gravado.

```powershell
cd 'D:\Aplicom\APLICOM ERL\classixmail\frontend'
npm install
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_CLASSIXMAIL_API_URL = 'http://127.0.0.1:3002'

npm run validar          # 0 violações e 0 não verificáveis
npm run typecheck
npm run build
npm test
```

O E2E do frontend sobe o Core na porta 55439 e o backend do CLASSIXMAIL na 55440,
faz login real com MFA e percorre contas, classificações, etiqueta manual, cópia
fiel `.eml`, anexos, a negação `403 CAPABILITY_NOT_PUBLISHED` da sincronização e
a revogação de sessão no Core. Antes de rodar, aplique as migrações do banco
`aplicom_classixmail` e exporte as variáveis do cluster de teste (item 10).
Execute as suítes em sequência: todas usam o mesmo cluster na porta 55432 e
truncam tabelas. **Nunca** aponte para produção.

Resultado após a Etapa D (acervo multi-conta): backend **57/57** (E2E do
arquivador + guardas de retenção e de corte) e frontend **44/44** (43 unitários e
1 E2E com Core e CLASSIXMAIL reais), `typecheck`/`build` aprovados e validador
`APLICOM_V1` com 0 violações e 0 não verificáveis.

## 15. APLICOM CLASSIXPAY — fatia fail-closed

Terceira fatia vertical e última dependência do CONVENS. Banco
`aplicom_classixpay`, role `classixpay_app` sem `BYPASSRLS` e tabela de controle
`classixpay_schema_migrations`. A credencial de máquina `classixpay.empresa-a`
também é registrada no seed de teste do Core, com permissão e quota de `email.send`.

`payment.charge` e `payment.refund` constam no catálogo universal como
`a_homologar`; `payment.webhook_ingest` não consta no catálogo universal.
Antes de qualquer chamada, o backend verifica `capacidadeExecutavel()` e o gate
local fail-closed, devolvendo `403 CAPABILITY_NOT_PUBLISHED` sem chamar o Core,
sem gravar `executions` e sem alterar o status da cobrança. Não há rota de
webhook, dado de cartão ou segredo de gateway.

```powershell
psql -h 127.0.0.1 -p 55432 -U postgres -c 'CREATE DATABASE aplicom_classixpay;'

cd 'D:\Aplicom\APLICOM ERL\classixpay\backend'
npm install

$env:APP_ENV = 'development'
$env:CLASSIXPAY_DATABASE_URL = 'postgres://classixpay_app:dev@127.0.0.1:55432/aplicom_classixpay'
$env:CLASSIXPAY_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_classixpay'
$env:CLASSIXPAY_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_classixpay'
$env:APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:APLICOM_CLIENT_ID = 'classixpay.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'

npm run db:bootstrap
npm run db:migrate
npm run build
npm test
```

A suíte do backend sobe o Core real na porta 55441 e cobre: bloqueio de
autorização sem execução no Core, idempotência por pedido, reembolso acima do
valor recusado, aviso real por `email.send`, isolamento entre tenants,
conciliação com extrato divergente, ausência de rota de webhook e disputas.

```powershell
cd 'D:\Aplicom\APLICOM ERL\classixpay\frontend'
npm install
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_CLASSIXPAY_API_URL = 'http://127.0.0.1:3003'

npm run validar
npm run typecheck
npm run build
npm test
```

O E2E do frontend sobe o Core na 55443 e o backend na 55444, com login real por
MFA, e percorre cobrança, bloqueio de autorização, aviso, assinatura, reembolso,
conciliação e disputa. Execute as suítes em sequência: todas usam o cluster na
porta 55432 e truncam tabelas. **Nunca** aponte para produção.

Resultado obtido: backend **13/13 testes E2E** e frontend **43/43** (42 unitários e
1 E2E com Core e CLASSIXPAY reais), `typecheck`/`build` aprovados e validador
`APLICOM_V1` com 0 violações e 0 não verificáveis. Nenhuma capacidade de pagamento
foi chamada: `payment.charge` e `payment.refund` devolveram `403` sem gravar
`executions` e sem alterar status. A cadeia completa fecha em **80 etapas, 0 falhas**
após a inclusão de todas as fatias, inclusive WEBNETSHOP e APLICOM ENTREGAS.

## 16. APLICOM CONVENS — fatia fail-closed

Quarta fatia vertical, com banco `aplicom_convens`, role `convens_app` sem
`BYPASSRLS` e tabela de controle `convens_schema_migrations`. A credencial de
máquina `convens.empresa-a` também é registrada no seed de teste do Core, com
permissão e quota de `email.send`.

`whatsapp.send`, `payment.charge` e a integração “tipo Bolten” **não** estão no
catálogo executável da base. Antes de qualquer chamada, o backend verifica
`capacidadeExecutavel()` e devolve `403 CAPABILITY_NOT_PUBLISHED` sem chamar o
Core, sem gravar `executions`, sem enviar mensagem externa e sem confirmar
cobrança. Não há rota de webhook, token de API ou credencial de provedor. O
vínculo com o RCAFácil é metadado declarativo: nenhum código de outro app é
importado. A única capacidade executada é `email.send`, para avisos de conversa.

```powershell
psql -h 127.0.0.1 -p 55432 -U postgres -c 'CREATE DATABASE aplicom_convens;'

cd 'D:\Aplicom\APLICOM ERL\convens\backend'
npm install

$env:APP_ENV = 'development'
$env:CONVENS_DATABASE_URL = 'postgres://convens_app:dev@127.0.0.1:55432/aplicom_convens'
$env:CONVENS_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_convens'
$env:CONVENS_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_convens'
$env:APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:APLICOM_CLIENT_ID = 'convens.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'

npm run db:bootstrap
npm run db:migrate
npm run build
npm test
```

A suíte do backend sobe o Core real na porta 55445 e cobre: consentimento e
anonimização LGPD, vínculo de oportunidade por metadado, deduplicação de contatos,
eventos e tags de conversa, bloqueio de `enviar-whatsapp` sem `execution`, aviso
real por `email.send`, catálogo, pedido com total calculado, bloqueio de `charge`,
isolamento entre tenants e ausência de rota de webhook.

```powershell
cd 'D:\Aplicom\APLICOM ERL\convens\frontend'
npm install
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_CONVENS_API_URL = 'http://127.0.0.1:3004'

npm run validar
npm run typecheck
npm run build
npm test
```

O E2E do frontend sobe o Core na 55447 e o backend na 55448, com login real por
MFA, e percorre contatos, anonimização, conversa, bloqueio de WhatsApp, aviso por
e-mail, catálogo, pedido e bloqueio de cobrança. Execute as suítes em sequência:
todas usam o cluster na porta 55432 e truncam tabelas. **Nunca** aponte para
produção.

Resultado obtido: backend **10/10 testes E2E** e frontend **43/43** (42 unitários e
1 E2E com Core e CONVENS reais), `typecheck`/`build` aprovados e validador
`APLICOM_V1` com 0 violações e 0 não verificáveis. Nenhuma capacidade não homologada
foi chamada: `whatsapp.send` e `payment.charge` devolveram `403` sem gravar
`executions`, sem enviar mensagem e sem confirmar cobrança.

## 17. APLICOM CLASSIXQUESTY — fatia fail-closed

Quinta fatia vertical, com banco `aplicom_classixquesty`, role `classixquesty_app`
sem `BYPASSRLS` e tabela de controle `classixquesty_schema_migrations`. A credencial
de máquina `classixquesty.empresa-a` também é registrada no seed de teste do Core,
com permissão e quota de `email.send`.

`survey.create` e `notification.push` **não** estão no catálogo executável da base.
O backend verifica `capacidadeExecutavel()` e devolve `403 CAPABILITY_NOT_PUBLISHED`
sem chamar o Core, sem gravar `executions`, sem publicar em serviço externo e sem
enviar push. Não há webhook, serviço externo de pesquisa ou credencial de provedor.
A única capacidade executada é `email.send`, para convites de participação.

```powershell
psql -h 127.0.0.1 -p 55432 -U postgres -c 'CREATE DATABASE aplicom_classixquesty;'

cd 'D:\Aplicom\APLICOM ERL\classixquesty\backend'
npm install

$env:APP_ENV = 'development'
$env:CLASSIXQUESTY_DATABASE_URL = 'postgres://classixquesty_app:dev@127.0.0.1:55432/aplicom_classixquesty'
$env:CLASSIXQUESTY_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_classixquesty'
$env:CLASSIXQUESTY_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_classixquesty'
$env:APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:APLICOM_CLIENT_ID = 'classixquesty.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'

npm run db:bootstrap
npm run db:migrate
npm run build
npm test
```

A suíte do backend sobe o Core real na porta 55449 e cobre: formulários versionados,
convite real por `email.send`, bloqueio de `publish-external` e `remind` sem
`execution`, submissão única, consentimento, prazo vencido, anonimato sem exposição
de participante ou IP, mínimo amostral no relatório, LGPD e isolamento entre tenants.

```powershell
cd 'D:\Aplicom\APLICOM ERL\classixquesty\frontend'
npm install
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_CLASSIXQUESTY_API_URL = 'http://127.0.0.1:3005'

npm run validar
npm run typecheck
npm run build
npm test
```

O E2E do frontend sobe o Core na 55451 e o backend na 55452, com login real por MFA,
e percorre formulário, perguntas, publicação, convite, bloqueios de homologação,
submissão, relatório, anonimização e exclusão. Execute as suítes em sequência:
todas usam o cluster na porta 55432 e truncam tabelas. **Nunca** aponte para produção.

Resultado obtido: backend **10/10 testes E2E** e frontend **43/43** (42 unitários e
1 E2E com Core e CLASSIXQUESTY reais), `typecheck`/`build` aprovados e validador
`APLICOM_V1` com 0 violações e 0 não verificáveis. Nenhuma capacidade a homologar
foi chamada: `survey.create` e `notification.push` devolveram `403` sem gravar
`executions`, sem publicar externamente e sem enviar push. A cadeia completa fecha
em **80 etapas, 0 falhas** após a inclusão de todas as fatias, inclusive WEBNETSHOP e APLICOM ENTREGAS.

## 18. APLICOM CLASSIXPRESTO — fatia fail-closed

Sexta fatia vertical, com banco `aplicom_classixpresto`, role `classixpresto_app`
sem `BYPASSRLS` e tabela de controle `classixpresto_schema_migrations`. A credencial
de máquina `classixpresto.empresa-a` também é registrada no seed de teste do Core,
com permissão e quota de `email.send`.

`fiscal.document_process` e `payment.refund` **não** estão no catálogo executável da
base. O backend verifica `capacidadeExecutavel()` e devolve `403
CAPABILITY_NOT_PUBLISHED` sem chamar o Core, sem gravar `executions`, sem validar o
corpo da requisição, sem alterar status e sem efeito externo. Não há API fiscal ou
bancária, webhook ou credencial de provedor. A única capacidade executada é
`email.send`, para avisos de aprovação e rejeição.

```powershell
psql -h 127.0.0.1 -p 55432 -U postgres -c 'CREATE DATABASE aplicom_classixpresto;'

cd 'D:\Aplicom\APLICOM ERL\classixpresto\backend'
npm install

$env:APP_ENV = 'development'
$env:CLASSIXPRESTO_DATABASE_URL = 'postgres://classixpresto_app:dev@127.0.0.1:55432/aplicom_classixpresto'
$env:CLASSIXPRESTO_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_classixpresto'
$env:CLASSIXPRESTO_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_classixpresto'
$env:APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:APLICOM_CLIENT_ID = 'classixpresto.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'

npm run db:bootstrap
npm run db:migrate
npm run build
npm test
```

A suíte do backend sobe o Core real na porta 55453 e cobre: política de alçada,
aprovação automática e registrada, notificação real por `email.send`, bloqueio de
documento fiscal e reembolso sem `execution`, adiantamento com baixa, fechamento e
exceção, lote contábil, eventos e isolamento entre tenants.

```powershell
cd 'D:\Aplicom\APLICOM ERL\classixpresto\frontend'
npm install
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_CLASSIXPRESTO_API_URL = 'http://127.0.0.1:3006'

npm run validar
npm run typecheck
npm run build
npm test
```

O E2E do frontend sobe o Core na 55455 e o backend na 55456, com login real por MFA,
e percorre política, despesa, aprovação, bloqueios de homologação, adiantamento,
fechamento e lote contábil. Execute as suítes em sequência: todas usam o cluster na
porta 55432 e truncam tabelas. **Nunca** aponte para produção.

Resultado obtido: backend **10/10 testes E2E** e frontend **44/44** (43 unitários e
1 E2E com Core e CLASSIXPRESTO reais), `typecheck`/`build` aprovados e validador
`APLICOM_V1` com 0 violações e 0 não verificáveis. Nenhuma capacidade a homologar
foi chamada: `fiscal.document_process` e `payment.refund` devolveram `403` sem
gravar `executions`, sem validar documento e sem solicitar reembolso. A cadeia
completa fecha em **80 etapas, 0 falhas** com a inclusão de todas as fatias.

> Revogação (D5) é aplicada pelo Core: após logout, o token deixa de autorizar
> execuções de capacidade. As rotas de domínio do RCAFácil validam assinatura,
> audiência, aplicativo e escopo via JWKS; consulta de revogação por rota exigiria
> um endpoint de introspecção no Core, que não foi inventado nesta fatia.

## 19. APLICOM OFICINA — placa canônica e fatia fail-closed

Sétima fatia vertical, com banco `aplicom_oficina`, role `oficina_app` sem
`BYPASSRLS` e tabela de controle `oficina_schema_migrations`. A credencial de
máquina `oficina.empresa-a` também é registrada no seed de teste do Core, com
permissão e quota de `email.send`.

A placa segue o modelo que circula no bloco: Mercosul `LLLNLNN` e cinza
`LLLNNNN`. A conversão troca apenas o segundo número pela letra da tabela
`0→A, 1→B, …, 9→J` (`ABC1234` → `ABC1C34`); a origem fica registrada com regra e
data. Letras A–J na quinta posição são convertidas; K–Z são nativas. Há histórico
com vigência, unicidade por tenant e busca pela forma antiga ou nova. Nenhuma
marca/modelo é inferido e nenhum serviço externo de placa é consultado.

`vehicle.data_query` e `fiscal.document_process` **não** estão no catálogo
executável da base. As rotas correspondentes verificam `capacidadeExecutavel()`
e devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar parâmetros ou corpo,
sem chamar o Core, sem gravar `executions`, sem alterar status e sem efeito
externo. A única capacidade executada é `email.send`, para avisar que a OS está
pronta. Fotos de inspeção são apenas referências externas: não há upload,
credencial ou binário no navegador.

```powershell
psql -h 127.0.0.1 -p 55432 -U postgres -c 'CREATE DATABASE aplicom_oficina;'

cd 'D:\Aplicom\APLICOM ERL\oficina\backend'
npm install

$env:APP_ENV = 'development'
$env:OFICINA_DATABASE_URL = 'postgres://oficina_app:dev@127.0.0.1:55432/aplicom_oficina'
$env:OFICINA_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_oficina'
$env:OFICINA_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_oficina'
$env:APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:APLICOM_CLIENT_ID = 'oficina.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'

npm run db:bootstrap
npm run db:migrate
npm run build
npm test
```

A suíte do backend sobe o Core real na porta 55457 e cobre placa canônica e
conversão, histórico e conflito, OS com orçamento aprovado, baixa atômica de
peças, agendamento sem sobreposição, aviso por `email.send`, inspeções,
bloqueios de homologação e isolamento entre tenants.

```powershell
cd 'D:\Aplicom\APLICOM ERL\oficina\frontend'
npm install
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_OFICINA_API_URL = 'http://127.0.0.1:3007'

npm run validar
npm run typecheck
npm run build
npm test
```

O E2E do frontend sobe o Core na 55459 e o backend na 55460, com login real por
MFA, e percorre cadastro e conversão de placa, OS, aprovação, estoque, agenda,
conclusão com `execution_id`/`trace_id`, fechamento e bloqueios `403`. Execute as
suítes em sequência: todas usam o cluster na porta 55432 e truncam tabelas.
**Nunca** aponte para produção.

## 20. APLICOM IAVENDAI — contabilidade fail-closed

Oitava fatia vertical, com banco `aplicom_iavendai`, role `iavendai_app` sem
`BYPASSRLS` e tabela de controle `iavendai_schema_migrations`. A credencial de
máquina `iavendai.empresa-a` também é registrada no seed de teste do Core, com
permissão e quota de `email.send`.

A regra de domínio fica no backend: plano de contas hierárquico com reclassificação
histórica, lançamentos com débito igual a crédito gravados em uma única transação,
linhas append-only e estorno por lançamento compensatório; inventário com saldo por
item/local sob `FOR UPDATE`, sem saldo negativo; linhas de extrato registradas
explicitamente no backend e conciliação com divergência para revisão humana;
períodos com data de corte que bloqueia lançamento retroativo; balanço, DRE e fluxo
de caixa calculados a partir dos lançamentos do tenant. Nenhum extrato é buscado no
Core e nenhum código de CLASSIXPAY é importado: a relação é metadado/capacidade
via Core.

`fiscal.document_process` e `payment.charge` **não** estão no catálogo executável
da base. Suas rotas verificam `capacidadeExecutavel()` e devolvem `403
CAPABILITY_NOT_PUBLISHED` antes de validar parâmetros ou corpo, sem chamar o Core,
sem gravar `executions`, sem alterar status e sem efeito externo. A única
capacidade executada é `email.send`, para avisar o fechamento do período, com
chave idempotente e `execution_id`/`trace_id` gravados na notificação.

```powershell
psql -h 127.0.0.1 -p 55432 -U postgres -c 'CREATE DATABASE aplicom_iavendai;'

cd 'D:\Aplicom\APLICOM ERL\iavendai\backend'
npm install

$env:APP_ENV = 'development'
$env:IAVENDAI_DATABASE_URL = 'postgres://iavendai_app:dev@127.0.0.1:55432/aplicom_iavendai'
$env:IAVENDAI_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_iavendai'
$env:IAVENDAI_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_iavendai'
$env:APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:APLICOM_CLIENT_ID = 'iavendai.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'

npm run db:bootstrap
npm run db:migrate
npm run build
npm test
```

A suíte do backend sobe o Core real na porta 55461 e cobre hierarquia e
reclassificação, lançamento balanceado sem gravação parcial, estorno append-only,
inventário sem saldo negativo, conciliação com revisão humana, relatórios,
fechamento com `email.send`, bloqueios de homologação e isolamento entre tenants.

```powershell
cd 'D:\Aplicom\APLICOM ERL\iavendai\frontend'
npm install
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_IAVENDAI_API_URL = 'http://127.0.0.1:3008'

npm run validar
npm run typecheck
npm run build
npm test
```

O E2E do frontend sobe o Core na 55463 e o backend na 55464, com login real por
MFA, e percorre contas e lançamentos, inventário, conciliação, fechamento com
`execution_id`/`trace_id`, relatórios e bloqueios `403`. Execute as suítes em
sequência: todas usam o cluster na porta 55432 e truncam tabelas. **Nunca** aponte
para produção.

Resultado obtido: backend **12/12 testes E2E** e frontend **47/47** (46 unitários e
1 E2E com Core e IAVENDAI reais), `typecheck`/`build` aprovados e validador
`APLICOM_V1` com 0 violações e 0 não verificáveis. Nenhuma capacidade a homologar
foi chamada: `fiscal.document_process` e `payment.charge` devolveram `403` antes
de validar corpo, sem gravar `executions` e sem cobrar ou emitir documento. A
cadeia completa fecha em **80 etapas, 0 falhas** com a inclusão de todas as fatias,
inclusive WEBNETSHOP e APLICOM ENTREGAS.

## 21. WEBNETSHOP — checkout fail-closed

Nona fatia vertical, com banco `aplicom_webnetshop`, role `webnetshop_app` sem
`BYPASSRLS`, tabela `webnetshop_schema_migrations` e RLS por tenant. Categorias,
produtos com publicação controlada, variantes, preços com vigência, carrinho por
sessão, checkout atômico/idempotente, pedido `pending_payment`, cancelamento e
devolução com estoque compensatório, opções de entrega locais e relatórios de venda
ficam no backend. CLASSIXPAY, APLICOM ENTREGAS e CONVENS são apenas
metadado/capacidade via Core, sem import de código entre aplicativos.

```powershell
cd 'D:\Aplicom\APLICOM ERL\webnetshop\backend'
npm install
$env:WEBNETSHOP_DATABASE_URL = 'postgres://webnetshop_app:dev@127.0.0.1:55432/aplicom_webnetshop'
$env:WEBNETSHOP_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_webnetshop'
$env:WEBNETSHOP_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_webnetshop'
$env:WEBNETSHOP_APP_PASSWORD = 'dev'
$env:APLICOM_CORE_URL = 'http://127.0.0.1:55465'
$env:APLICOM_CLIENT_ID = 'webnetshop.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'

npm run db:bootstrap
npm run db:migrate
npm run build
npm test

cd 'D:\Aplicom\APLICOM ERL\webnetshop\frontend'
npm install
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_WEBNETSHOP_API_URL = 'http://127.0.0.1:3009'

npm run validar
npm run typecheck
npm run build
npm test
```

A suíte do backend sobe o Core real na 55465 e o backend na 3009; a do frontend
sobe o Core na 55467 e o backend na 55468, com login e MFA reais. Execute as suítes
em sequência: todas usam o cluster na porta 55432 e truncam tabelas. **Nunca** aponte
para produção.

Resultado obtido: backend **12/12 testes E2E** e frontend **47/47** (46 unitários e
1 E2E com Core e WEBNETSHOP reais), `typecheck`/`build` aprovados e validador
`APLICOM_V1` com 0 violações e 0 não verificáveis. `payment.charge`,
`payment.refund` e `shipping.quote` devolveram `403 CAPABILITY_NOT_PUBLISHED`
antes de validar corpo, sem chamada ao Core, sem `executions`, sem estoque, sem
pedido e sem mudança de status. Somente `email.send` foi executado, com
`executionId`/`traceId` registrados no pedido; nenhum pedido foi marcado como pago.
A validação final fechou em **80 etapas, 0 falhas**, com OpenAPI idêntico nas duas
cópias (SHA-256 `23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`).
Detalhes em [`webnetshop/README.md`](./webnetshop/README.md) e
[`webnetshop/frontend/README.md`](./webnetshop/frontend/README.md).

## 22. APLICOM ENTREGAS — logística fail-closed

Décima fatia vertical, com banco `aplicom_entregas`, role `entregas_app` sem
`BYPASSRLS`, tabela `entregas_schema_migrations` e RLS por tenant. Zonas por
prefixo de CEP, opções locais, veículos com placa convertida para Mercosul,
entregadores, rotas com reserva sem sobreposição sob `FOR UPDATE`, paradas
ordenadas, entregas idempotentes com referência opaca, checkpoints append-only,
comprovante textual, cancelamento que libera atribuição e relatórios ficam no
backend. WEBNETSHOP é apenas metadado/capacidade via Core, sem
import de código entre aplicativos.

```powershell
cd 'D:\Aplicom\APLICOM ERL\entregas\backend'
npm install
$env:APP_ENV = 'development'
$env:ENTREGAS_DATABASE_URL = 'postgres://entregas_app:dev@127.0.0.1:55432/aplicom_entregas'
$env:ENTREGAS_DATABASE_ADMIN_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_entregas'
$env:ENTREGAS_BOOTSTRAP_URL = 'postgres://postgres@127.0.0.1:55432/aplicom_entregas'
$env:ENTREGAS_APP_PASSWORD = 'dev'
$env:APLICOM_CLIENT_ID = 'entregas.empresa-a'
$env:APLICOM_CLIENT_SECRET = 'segredo-teste'
$env:DATABASE_URL = 'postgres://aplicom_app:dev@127.0.0.1:55432/aplicom'
$env:DATABASE_ADMIN_URL = 'postgres://aplicom_operator:dev@127.0.0.1:55432/aplicom'
$env:SECRETS_ENCRYPTION_KEY = [Convert]::ToBase64String([byte[]](1..32 | ForEach-Object { 7 }))
$env:JWT_ISSUER = 'aplicom'
$env:JWT_AUDIENCE = 'aplicom-core'

npm run db:bootstrap
npm run db:migrate
npm run build
npm test

cd 'D:\Aplicom\APLICOM ERL\entregas\frontend'
npm install
$env:VITE_APLICOM_CORE_URL = 'http://127.0.0.1:3000'
$env:VITE_ENTREGAS_API_URL = 'http://127.0.0.1:3010'

npm run validar
npm run typecheck
npm run build
npm test
```

A suíte do backend sobe o Core real na 55469 e o backend na 3010; a do frontend
sobe o Core na 55471 e o backend na 55472, com login e MFA reais. Execute as
suítes em sequência: todas usam o cluster na porta 55432 e truncam tabelas.
**Nunca** aponte para produção.

Resultado obtido: backend **12/12 testes E2E** e frontend **47/47** (46 unitários
e 1 E2E com Core e APLICOM ENTREGAS reais), `typecheck`/`build` aprovados e
validador `APLICOM_V1` com 0 violações e 0 não verificáveis. `shipping.quote` e
`tracking.query` devolveram `403 CAPABILITY_NOT_PUBLISHED` antes de validar
corpo, sem chamada ao Core, sem `executions` e sem mudança de estado. Somente
`email.send` foi executado, na saída da rota e na conclusão da entrega, com
`executionId`/`traceId` registrados em `notifications`; nenhuma entrega foi
marcada como paga e nenhuma transportadora foi consultada. A validação final
fechou em **80 etapas, 0 falhas**, com OpenAPI idêntico nas duas cópias
(SHA-256 `23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`).
Detalhes em [`entregas/README.md`](./entregas/README.md),
[`entregas/backend/README.md`](./entregas/backend/README.md) e
[`entregas/frontend/README.md`](./entregas/frontend/README.md).

## 23. Varredura, auditoria e vistoria finais

> Registro histórico: as contagens "12 aplicativos" e "doze
> frontends/backends" desta seção refletem a classificação da varredura de
> 24-27/11/2026 e das revalidações de 29/11/2026. A classificação vigente é
> 6 Base (aplicom, aplicom-core, aplicom-back, aplicom-vision, aplicom-fiscaly,
> aplicom-aidia) e 12 aplicações filhas (incluindo entregas e Clinic).

Antes dos dois passos críticos (AIDIA e ERLy), o workspace passou por varredura
file-a-file, auditoria de dependências, conformidade de catálogo, checagem de
RLS/roles e vistoria de persistência. Resultado: **82 correções aplicadas**
(C00–C81) e **0 dívidas abertas**, registradas em
[`aplicom-core/INVENTARIO_DIVIDAS.md`](./aplicom-core/INVENTARIO_DIVIDAS.md).

- **Órfãos/lixo:** quatro módulos sem import, teste ou documento foram removidos
  do Core (`session.service`, `sso.provider`, `classification.service`,
  `promotion.service`) junto com seus artefatos `dist`; processo órfão de shell
  encerrado; 0 diretórios vazios pelos padrões verificados, 0 marcadores
  `TODO/FIXME/XXX/HACK`, 0 `catch` vazio, 0 caches `.vite`, 0 logs/temp.
- **Inconsistências:** descrições de seis capacidades `a_homologar` deixaram de
  afirmar homologação; escopo documental passou de 11 para 12 aplicativos;
  `aplicom-back` ganhou lockfile para `npm audit` sem `ENOLOCK`.
- **Persistência:** `scripts/migrate.ts` do Core agora usa
  `aplicom_schema_migrations`, transação por arquivo e baseline seguro para
  bancos já migrados até `0009`; reexecutar é idempotente (validado em banco
  novo e em baseline). O banco `aplicom` registrou 11 linhas de controle.
- **Brechas:** `drizzle-orm` 0.45.4 em Core e dez backends (CVE de SQL injection),
  `vitest` 5.1.2 em todos os 23 pacotes com suíte (RCE em `tinypool`/
  `@vitest/mocker`), `happy-dom` 21.0.4 nos dez frontends (RCE/SSRF/cookies) e
  override do `esbuild` aninhado do `drizzle-kit`. `npm audit --audit-level=low`
  fecha com **0 vulnerabilidades nos 24 pacotes**.
- **Lentidão:** nenhuma consulta irrestrita em laço de requisição. Os laços com
  `await` encontrados são sequenciais por necessidade de ordem e integridade
  (envio de e-mails, publicação do outbox, estoque, alçadas, rateio, reserva de
  rota); listagens com mapeamento por item operam sobre conjuntos já filtrados
  por tenant e não foram alteradas nesta fatia.

Revalidação encadeada após as correções: **80 etapas, 0 falhas**, com as duas
cópias do OpenAPI idênticas (SHA-256
`23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`). Após essa
linha de base, a AIDIA-1 foi implementada e validada: cadeia v9 com **87 etapas, 0
falhas**, `SPEC.md` preservado, `ai.completion`, `embedding.create` e
`payment.charge` bloqueados antes de corpo/Core/estado, e custo financeiro
mostrado como “não informado pelo Core” porque a API do Core ainda não o expõe.
Em seguida, a ERLy-1 foi escrita do zero e validada: cadeia v9 com **94 etapas, 0
falhas**, `SPEC.md` e `README.md` revisados para descrever o agente e seu manual
de uso, consulta determinística com fonte declarada, `ai.completion`,
`embedding.create` e `moderation.check` bloqueados em `onRequest`, e nenhum
arquivo da AIDIA copiado, clonado ou renomeado. Detalhes em
[`aplicom-aidia/README.md`](./aplicom-aidia/README.md) e [`erly/README.md`](./erly/README.md).

Revalidação da fatia P2 em 29/11/2026: cadeia v9 de **94 etapas, 0 falhas**, com
base 23/23, Vision 29/29, doze frontends com `APLICOM_V1` aprovado e doze
backends com migrações aprovadas. O OpenAPI passou a incluir os códigos de erro
canônicos e as duas cópias compartilham o SHA-256
`3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24`. Os frontends de AIDIA-1
e ERLy-1 não foram alterados; seus backends receberam apenas a canonização de
erros. Registro completo em
[`aplicom-vision/COLOR_STUDIO_SPEC.md`](./aplicom-vision/COLOR_STUDIO_SPEC.md).

Revalidação da fatia P3 em 29/11/2026: cadeia v9 de **94 etapas, 0 falhas**, com
base 23/23, Vision 30/30, doze frontends com `APLICOM_V1` aprovado e doze
backends com migrações aprovadas. A varredura de higiene encontrou 0 pendências;
os dez frontends autorizados receberam o link “Pular para o conteúdo” no shell e
as dicas de preenchimento em login/MFA. O OpenAPI permanece com o SHA-256
`3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24`, `theme.css` não foi
alterado e os frontends de AIDIA-1 e ERLy-1 seguem congelados.

Revalidação final após P4, P5 e P6 em 29/11/2026: cadeia v9 de **94 etapas, 0
falhas**, com base 26/26, Vision 30/30, doze backends e doze frontends
aprovados. Antes da cadeia, aplicar as novas migrações locais de
`email_outbox` em cada banco de app (um arquivo `0001_`/`0002_email_outbox.sql`
por backend) com `npm run db:migrate`; as suítes E2E não aplicam migrações. A
P4 acrescentou um evento gravado antes do efeito externo e publicado no mesmo
request, preservando as chaves legadas e o teste 503 do IAVENDAI. A P5
declarou `APC-CUSTOM-RCAFACIL-01` no config do Vision do RCAFácil, sem CSS
local, JWT, OpenAPI ou `theme.css` novos. A P6 estendeu a paridade de
acessibilidade aos frontends de AIDIA e ERLy. O hash do OpenAPI segue
`3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24`.
