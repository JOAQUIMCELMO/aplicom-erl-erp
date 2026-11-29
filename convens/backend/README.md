# Backend do APLICOM CONVENS

Fatia vertical de relacionamento com o cliente. Contatos, consentimento e
anonimização, conversas, atendimento, tags, mensagens registradas, catálogo
conversacional e pedidos originados da conversa ficam aqui; nada dessa regra de
domínio foi colocada no APLICOM Core ou no APLICOM Vision.

## Fronteira

| Responsabilidade | Onde fica |
|---|---|
| Contatos, conversas, atendimento, catálogo e pedidos da conversa | Este backend |
| Identidade, token, capacidade, e-mail, segredos, auditoria e medição | APLICOM Core |
| Layout de atendimento e histórico da conversa | APLICOM Vision |

O CONVENS não conhece provedor de WhatsApp, gateway de pagamento ou a
integração "tipo Bolten": não guarda token de API, PAN, CVV ou segredo de
provedor, e não acessa o banco do Core. Nenhum schema zod aceita credencial de
provedor. A única capacidade executada de verdade é `email.send`, via
`POST /api/v1/services/execute` do Core. O token do usuário é validado pelo
JWKS público do Core (`jose`) e `app_id` é conferido com
`codigoCanonicoAplicativo`.

## Capacidades a homologar (D17)

`whatsapp.send`, `payment.charge` e a integração "tipo Bolten" **não são
executáveis**. Não há chamada ao Core para essas capacidades, não há gravação
em `executions`, não há envio de mensagem, não há confirmação de cobrança e
nenhum status é alterado. `capacidadeExecutavel()` é consultado antes de
qualquer tentativa; as rotas `/conversations/:id/enviar-whatsapp` e
`/orders/:id/charge` devolvem sempre `403 CAPABILITY_NOT_PUBLISHED` com
mensagem em pt-BR sobre a homologação. Pedidos nascem em
`pending_homologacao`. Não existe rota `/webhooks`: eventos externos não são
simulados. O vínculo com oportunidades do RCAFácil é somente metadado — sem
importar código do RCAFácil e sem chamada de rede.

## Banco

Banco exclusivo `aplicom_convens` com a role `convens_app` sem `BYPASSRLS`. A
tabela de controle é `convens_schema_migrations`. Todas as tabelas de tenant
têm `tenant_id`, RLS `ENABLE` + `FORCE` e política fail-closed. O contexto é
definido por `set_config('app.current_tenant', $2, true)` dentro da transação.
Eventos de contato e conversa, mensagens, notificações e itens de pedido são
append-only por trigger.

## Preparação

```powershell
# como superusuário, uma vez
psql -c 'CREATE DATABASE aplicom_convens;'

cd 'D:\Aplicom\APLICOM ERL\convens\backend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install
# exporte as variáveis de .env.example (CONVENS_APP_PASSWORD é obrigatório)
npm run db:bootstrap   # cria convens_app, senha e privilégios
npm run db:migrate     # tabelas, índices, RLS e grants (idempotente)
npm run build
npm test
```

## Endpoints

Prefixo `/api/v1/convens`. Todos exigem `Authorization: Bearer <token emitido
pelo Core>` exceto `/health`. O `tenant_id` nunca é aceito no corpo. Datas e
valores monetários usam camelCase no JSON e snake_case no banco.

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/health` | Status público do aplicativo |
| POST | `/contacts` | Criar contato (dedupe por tenant + e-mail) |
| GET | `/contacts` | Listar contatos do tenant |
| GET | `/contacts/:id` | Buscar contato |
| POST | `/contacts/:id/anonimizar` | Redigir dados e registrar `anonymized` |
| POST | `/contacts/:id/vincular-oportunidade` | Ligar oportunidade por metadado |
| POST | `/conversations` | Abrir conversa para um contato |
| GET | `/conversations` | Listar conversas |
| GET | `/conversations/:id` | Buscar conversa |
| POST | `/conversations/:id/assign` | Atribuir operador e registrar `assigned` |
| POST | `/conversations/:id/close` | Encerrar e registrar `closed` |
| GET | `/conversations/:id/events` | Eventos em ordem cronológica |
| POST | `/conversations/:id/tags` | Adicionar tag (dedupe por tenant + conversa + tag) |
| GET | `/conversations/:id/tags` | Listar tags |
| POST | `/conversations/:id/messages` | Registrar mensagem inbound append-only |
| GET | `/conversations/:id/messages` | Listar mensagens registradas |
| POST | `/conversations/:id/enviar-whatsapp` | Sempre 403: capacidade a homologar |
| POST | `/conversations/:id/notificar-email` | Aviso por `email.send` com idempotência |
| POST | `/catalog-items` | Criar item de catálogo (dedupe por sku) |
| GET | `/catalog-items` | Listar catálogo |
| POST | `/catalog-items/:id/disponibilidade` | Alterar disponibilidade |
| POST | `/orders` | Registrar pedido pendente com total calculado |
| GET | `/orders` | Listar pedidos |
| GET | `/orders/:id` | Buscar pedido com itens |
| POST | `/orders/:id/charge` | Sempre 403: capacidade a homologar |
| GET | `/visual-preferences` | Preferência visual resolvida do COLOR STUDIO |
| PUT | `/visual-preferences` | Salvar `{ ambiente, modo }` no escopo do token |
| DELETE | `/visual-preferences` | Restaurar o padrão oficial no escopo do token |

## COLOR STUDIO

A preferência visual é persistida neste aplicativo, nunca no Vision ou no Core.
A tabela `visual_preferences` usa RLS por `tenant_id`; o corpo nunca informa
tenant, aplicativo ou sujeito. Um token de pessoa grava no escopo `usuario`; um
token de máquina grava no escopo `aplicativo`. A resolução segue
`aplicativo > empresa > usuario > padrão oficial`.

## Validação

Suíte E2E com Core real (JWKS via HTTP na porta 55445, inject para as demais
chamadas), banco Core em 55432 e banco CONVENS separado. Cobre health,
autenticação, dedupe e anonimização de contatos, vínculo por metadado, eventos
e tags, registro inbound, bloqueio de WhatsApp e de cobrança sem nenhuma
`execution` no Core, envio real de `email.send` com idempotência, catálogo,
pedido com total calculado, isolamento entre tenants e ausência de webhooks.
