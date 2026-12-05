# APLICOM AIDIA — backend da fatia AIDIA-1

Escopo implementado: catálogo de planos, assinaturas, upgrade/downgrade, cotas, rateio determinístico por projeto, registro idempotente de consumo, relatório e gate fail-closed de capacidades a homologar.

Fora de escopo: provedores de IA, chaves de modelo, roteador de inferência, sync de catálogo externo, licença/Premium, MCP, desktop, cobrança real e integrações externas. Nada disso foi copiado do repositório de referência.

## Fronteira

- Identidade e tokens vêm do APLICOM Core (JWKS público, `issuer=aplicom`, `audience=aplicom-core`).
- O tenant é lido do token. `tenant_id` no corpo, quando presente, precisa coincidir; divergência retorna `403 TENANT_MISMATCH`.
- Nenhuma regra de domínio entra na base `@aplicom/base` ou no Core.
- `email.send` é a única capacidade executável e é usada apenas como demo determinística do Core.
- `ai.completion`, `embedding.create` e `payment.charge` retornam `403 CAPABILITY_NOT_PUBLISHED` em `onRequest`, antes da leitura/validação do corpo, antes de autenticação, antes de qualquer chamada ao Core, sem gravar `executions`, sem registrar consumo e sem alterar estado.

## Banco isolado

Cluster de desenvolvimento na porta `55432`. Nunca apontar para produção.

```powershell
$env:PGPASSWORD='dev'
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -h 127.0.0.1 -p 55432 -U postgres -d postgres -c 'CREATE DATABASE aplicom_aidia OWNER postgres'
```

Variáveis obrigatórias:

| Variável | Uso |
|---|---|
| `AIDIA_DATABASE_URL` | conexão do aplicativo (`aidia_app`, sem `BYPASSRLS`) |
| `AIDIA_DATABASE_ADMIN_URL` | aplicação das migrações |
| `AIDIA_BOOTSTRAP_URL` | superusuário, uso único na criação de `aidia_app` |
| `AIDIA_APP_PASSWORD` | senha do role `aidia_app` |
| `APLICOM_CORE_URL` | Core local (testes usam `http://127.0.0.1:55470`) |
| `APLICOM_CLIENT_ID` / `APLICOM_CLIENT_SECRET` | credencial de máquina registrada no Core |
| `AIDIA_PORT` | porta do segundo backend (padrão `3011`) |

Bootstrap e migrações versionadas:

```powershell
npm run db:bootstrap
npm run db:migrate
```

`aidia_schema_migrations` controla a aplicação. As quatro tabelas de domínio têm `tenant_id`, `created_at`, `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY` e política `USING`/`WITH CHECK` com `current_setting('app.current_tenant', true)::uuid`. O role `aidia_app` foi criado com `NOBYPASSRLS`.

## Endpoints

Base: `/api/v1/aidia`.

- `GET /health`
- `GET/POST /planos`
- `GET /modelos` — sempre sem modelos publicados enquanto não houver homologação ERL.
- `GET/POST /assinatura`, `POST /assinatura/pausar`, `POST /assinatura/cancelar`
- `GET/POST /cotas`, `POST /cotas/ratear`
- `GET /consumo?de=...&ate=...`
- `POST /avisos` — aviso determinístico pelo Core, com idempotência e verificação de cota antes da chamada.
- `GET/POST /guard`, `GET/PUT /politicas`, `GET/PUT /limites`
- `GET /evals`, `GET /finops/semanal`
- `POST /openai/chat/completions` — adaptador não-streaming; `OBDC` em `onRequest` bloqueia desvio de identidade antes de qualquer efeito.
- `GET /protocolos` — catálogo somente leitura dos cinco códigos de controle; tenant sempre do token.
- `POST /capacidades/:codigo/executar` — sempre `403` para as capacidades a homologar.

Contratos HTTP usam `snake_case`, como o Core. Custos financeiros só aparecem quando o Core devolve o valor; ausência permanece `null`, sem estimativa local.

## Verificação

```powershell
npm run build
npm test
node 'D:\Aplicom\APLICOM ERL\aplicom-back\bin\validar.js' .
```

A suíte E2E usa o Core real em `127.0.0.1:55470`, o AIDIA em `3011` e o banco isolado `aplicom_aidia`. As suítes truncam tabelas e não devem rodar em paralelo com outras suítes do cluster.
