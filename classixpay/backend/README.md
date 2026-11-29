# Backend do APLICOM CLASSIXPAY

Fatia vertical de organização de pagamentos. Cobranças, assinaturas,
reembolsos, extratos, conciliação, disputas e notificações ficam aqui; nada
dessa regra de domínio foi colocada no APLICOM Core ou no APLICOM Vision.

## Fronteira

| Responsabilidade | Onde fica |
|---|---|
| Cobranças, assinaturas, reembolsos, extratos, conciliação e disputas | Este backend |
| Identidade, token, capacidade, e-mail, segredos, auditoria e medição | APLICOM Core |
| Layout de checkout, histórico e painel de conciliação | APLICOM Vision |

O CLASSIXPAY não conhece gateway, não guarda PAN, CVV, token de gateway nem
segredo, e não acessa o banco do Core. Nenhum schema zod aceita campo de
cartão. A única capacidade executada de verdade é `email.send`, via
`POST /api/v1/services/execute` do Core. O token do usuário é validado pelo
JWKS público do Core (`jose`) e `app_id` é conferido com
`codigoCanonicoAplicativo`.

## Capacidades a homologar (D17)

`payment.charge`, `payment.refund` e `payment.webhook_ingest` **não são
executáveis**. Não há chamada ao Core para essas capacidades, não há gravação
em `executions`, não há rota de webhook e nenhuma cobrança é marcada como paga.
`capacidadeExecutavel()` é consultado antes de qualquer tentativa; as rotas
`/charges/:id/authorize` e `/refunds/:id/authorize` devolvem sempre
`403 CAPABILITY_NOT_PUBLISHED` com mensagem em pt-BR sobre a homologação.
Cobranças e reembolsos nascem em `pending_homologacao`.

## Banco

Banco exclusivo `aplicom_classixpay` com a role `classixpay_app` sem
`BYPASSRLS`. A tabela de controle é `classixpay_schema_migrations`. Todas as
tabelas de tenant têm `tenant_id`, RLS `ENABLE` + `FORCE` e política
fail-closed. O contexto é definido por
`set_config('app.current_tenant', $2, true)` dentro da transação. Eventos de
assinatura, revisões de conciliação e notificações são append-only por trigger.

## Preparação

```powershell
# como superusuário, uma vez
psql -c 'CREATE DATABASE aplicom_classixpay;'

cd 'D:\Aplicom\APLICOM ERL\classixpay\backend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install
# exporte as variáveis de .env.example (CLASSIXPAY_APP_PASSWORD é obrigatório)
npm run db:bootstrap   # cria classixpay_app, senha e privilégios
npm run db:migrate     # tabelas, índices, RLS e grants (idempotente)
npm run build
npm test
```

## Endpoints

Prefixo `/api/v1/classixpay`. Todos exigem `Authorization: Bearer <token emitido
pelo Core>` exceto `/health`. O `tenant_id` nunca é aceito no corpo. As
assinaturas (criação, listagem, pausa, cancelamento e renovação) incluem
`events: [{ type, actor, createdAt }]` em ordem cronológica.
`dueDate`, `occurredAt` e `deadline` aceitam `YYYY-MM-DD` (interpretado como
`00:00:00Z`) ou ISO datetime.

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/health` | Status público do aplicativo |
| POST | `/charges` | Criar cobrança pendente (dedupe por pedido) |
| GET | `/charges` | Listar cobranças |
| GET | `/charges/:id` | Buscar cobrança |
| POST | `/charges/:id/authorize` | Sempre 403: capacidade a homologar |
| POST | `/charges/:id/notify` | Aviso por `email.send` com idempotência |
| POST | `/subscriptions` | Criar assinatura `draft` |
| GET | `/subscriptions` | Listar assinaturas |
| POST | `/subscriptions/:id/pause` | Pausar e registrar evento |
| POST | `/subscriptions/:id/cancel` | Cancelar e registrar evento |
| POST | `/subscriptions/:id/renew` | Registrar `renewal_scheduled` sem mudar status |
| POST | `/refunds` | Registrar reembolso pendente, limitado ao valor da cobrança |
| POST | `/refunds/:id/authorize` | Sempre 403: capacidade a homologar |
| GET | `/refunds` | Listar reembolsos |
| POST | `/statements` | Registrar extrato externo (dedupe por `externalId`) |
| POST | `/reconciliation` | Comparar extratos e cobranças, criando revisões |
| GET | `/reconciliation/reviews` | Listar divergências |
| POST | `/disputes` | Registrar disputa com responsável e prazo |
| GET | `/disputes` | Listar disputas |
| GET | `/visual-preferences` | Preferência visual resolvida do COLOR STUDIO |
| PUT | `/visual-preferences` | Salvar `{ ambiente, modo }` no escopo do token |
| DELETE | `/visual-preferences` | Restaurar o padrão oficial no escopo do token |

## COLOR STUDIO

A preferência visual é persistida neste aplicativo, nunca no Vision ou no Core.
A tabela `visual_preferences` usa RLS por `tenant_id`; o corpo nunca informa
tenant, aplicativo ou sujeito. Um token de pessoa grava no escopo `usuario`; um
token de máquina grava no escopo `aplicativo`. A resolução segue
`aplicativo > empresa > usuario > padrão oficial`.

Não existe rota `/webhooks`: eventos de pagamento dependem de
`payment.webhook_ingest` e não são simulados.

## Validação

Suíte E2E com Core real (JWKS via HTTP na porta 55441, inject para as demais
chamadas), banco Core em 55432 e banco CLASSIXPAY separado. Cobre health,
autenticação, idempotência, bloqueio de autorizações de pagamento, reembolso
limitado, envio real de `email.send`, isolamento entre tenants, reconciliação
sem alteração de status, ausência de webhooks, disputas e assinaturas.
