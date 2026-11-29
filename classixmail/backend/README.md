# Backend do APLICOM CLASSIXMAIL

Fatia vertical de gestão de e-mails. Toda regra de caixa, domínio, template,
campanha, destinatário e envio fica aqui; nada dela foi colocada no APLICOM Core
ou no APLICOM Vision.

## Fronteira

| Responsabilidade | Onde fica |
|---|---|
| Caixas, domínios, templates, campanhas, destinatários e preferências | Este backend |
| Identidade, token, capacidade, e-mail, segredos, auditoria e medição | APLICOM Core |
| Layout da caixa de entrada, editor e painel de campanhas | APLICOM Vision |

O CLASSIXMAIL não conhece fornecedor de e-mail, não guarda chave de API e não
acessa o banco do Core. A única saída é `POST /api/v1/services/execute` do Core
com `email.send`. O token do usuário é validado pelo JWKS público do Core
(`jose`) e `app_id` é conferido com `codigoCanonicoAplicativo`.

`email.inbox_sync` e `email.event_ingest` **não** foram implementados: estão a
homologar. Não há endpoint que finja evento real de abertura/clique ou
provedor externo. A verificação de domínio e a aprovação de template são
aprovações internas, sem consulta a DNS.

## Banco

Banco exclusivo `aplicom_classixmail` com a role `classixmail_app` sem
`BYPASSRLS`. A tabela de controle é `classixmail_schema_migrations`. Todas as
tabelas de tenant têm `tenant_id`, RLS `ENABLE` + `FORCE` e política fail-closed.
O contexto é definido por `set_config('app.current_tenant', $2, true)` dentro da
transação. `sends` é append-only por trigger e único por tenant + chave de
idempotência.

## Preparação

```powershell
# como superusuário, uma vez
psql -c 'CREATE DATABASE aplicom_classixmail;'

cd 'D:\Aplicom\APLICOM ERL\classixmail\backend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install
# exporte as variáveis de .env.example (CLASSIXMAIL_APP_PASSWORD é obrigatório)
npm run db:bootstrap   # cria classixmail_app, senha e privilégios
npm run db:migrate     # tabelas, índices, RLS e grants (idempotente)
npm run build
npm test
```

## Endpoints

Prefixo `/api/v1/classixmail`. Todos exigem `Authorization: Bearer <token emitido pelo Core>` exceto `/health`. O `tenant_id` nunca é aceito no corpo.

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/health` | Status público do aplicativo |
| POST | `/mailboxes` | Criar caixa (dedupe por endereço no tenant) |
| GET | `/mailboxes` | Listar caixas |
| POST | `/domains` | Cadastrar domínio (`pending`) |
| POST | `/domains/:id/verify` | Aprovação interna (`actor`, `evidence`) |
| GET | `/domains` | Listar domínios |
| POST | `/templates` | Criar template (versão 1, `draft`) |
| POST | `/templates/:id/approve` | Aprovação interna (`actor`) |
| GET | `/templates` | Listar templates |
| POST | `/campaigns` | Criar campanha e destinatários |
| POST | `/campaigns/:id/schedule` | Agendar (exige domínio verificado e template aprovado) |
| POST | `/campaigns/:id/send` | Enviar via `email.send` do Core |
| GET | `/campaigns` | Listar campanhas |
| GET | `/campaigns/:id` | Buscar campanha |
| GET | `/campaigns/:id/sends` | Registros locais de envio |
| POST | `/recipients/:id/opt-out` | Registrar preferência de não receber |
| GET | `/recipients?campaignId=<uuid>` | Listar destinatários da campanha |
| GET | `/visual-preferences` | Preferência visual resolvida do COLOR STUDIO |
| PUT | `/visual-preferences` | Salvar `{ ambiente, modo }` no escopo do token |
| DELETE | `/visual-preferences` | Restaurar o padrão oficial no escopo do token |

## COLOR STUDIO

A preferência visual é persistida neste aplicativo, nunca no Vision ou no Core.
A tabela `visual_preferences` usa RLS por `tenant_id`; o corpo nunca informa
tenant, aplicativo ou sujeito. Um token de pessoa grava no escopo `usuario`; um
token de máquina grava no escopo `aplicativo`. A resolução segue
`aplicativo > empresa > usuario > padrão oficial`.

## Envio de e-mail

O envio usa somente a capacidade `email.send` do Core. Destinatários com
`opt_out = true` são ignorados antes da chamada. A chave de idempotência é
`classixmail-<campaign_id>-<recipient_id>-send`, determinística, e cada registro
local guarda `execution_id`, `trace_id` e `connector_version` devolvidos pelo
Core. Repetir `/send` reutiliza os registros existentes; o Core também devolve a
mesma execução para a mesma chave.

## Validação

Suíte E2E com Core real (JWKS via HTTP na porta 55437, inject para as demais
chamadas), banco Core em 55432 e banco CLASSIXMAIL separado. Cobre health,
autenticação, verificação de domínio, aprovação de template, opt-out,
idempotência, isolamento entre tenants e as regras de bloqueio de envio.
