# Backend do APLICOM RCAFácil

Fatia vertical funcional do primeiro aplicativo do ecossistema. Toda regra de
domínio fica aqui; nada dela foi colocada no APLICOM Core ou no APLICOM Vision.

## Fronteira

| Responsabilidade | Onde fica |
|---|---|
| Contatos, oportunidades, etapas, atividades, propostas, metas, comissões e previsão | Este backend |
| Identidade, token, capacidade, e-mail, segredos, auditoria e medição | APLICOM Core |
| Layout das telas | APLICOM Vision |

O RCAFácil não conhece fornecedor de e-mail, não guarda chave de API e não acessa o
banco do Core. A única saída é `POST /api/v1/services/execute` do Core com
`email.send`. O token do usuário é validado pelo JWKS público do Core (`jose`).

## Banco

Banco exclusivo `aplicom_rca` com a role `rca_app` sem `BYPASSRLS`. Esses nomes,
a tabela de controle `rca_schema_migrations`, a credencial legada
`rca.empresa-a` e o código `APLICOM_RCA` são aliases preservados somente para
migração; o nome canônico é `APLICOM_RCAFACIL`. Todas as tabelas de tenant têm
`tenant_id`, RLS `ENABLE` + `FORCE` e política fail-closed. O contexto é definido
por `set_config('app.current_tenant', $2, true)` dentro da transação.

`stage_history` e `commissions` são append-only por trigger.

## Preparação

```powershell
# como superusuário, uma vez
psql -c 'CREATE DATABASE aplicom_rca;'

cd 'D:\Aplicom\APLICOM ERL\rcafacil\backend'
npm install
# exporte as variáveis de .env.example
npm run db:bootstrap   # cria rca_app, senha e privilégios
npm run db:migrate     # tabelas, índices, RLS e grants (idempotente)
npm run build
npm test
```

## Endpoints

Todos exigem `Authorization: Bearer <token emitido pelo Core>` exceto `/health`.
O `tenant_id` nunca é aceito no corpo: ele vem do token.

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/health` | Status público do aplicativo |
| POST | `/api/v1/rcafacil/contacts` | Criar contato (dedupe por e-mail no tenant) |
| GET | `/api/v1/rcafacil/contacts` | Listar contatos |
| POST | `/api/v1/rcafacil/opportunities` | Criar oportunidade e registrar etapa inicial |
| GET | `/api/v1/rcafacil/opportunities` | Listar oportunidades (filtro opcional `stage`) |
| GET | `/api/v1/rcafacil/opportunities/:id` | Buscar oportunidade por ID |
| POST | `/api/v1/rcafacil/opportunities/:id/move` | Mover etapa com ator e motivo |
| GET | `/api/v1/rcafacil/opportunities/:id/history` | Histórico completo de etapas |
| POST | `/api/v1/rcafacil/opportunities/:id/activities` | Registrar ligação, reunião ou tarefa |
| GET | `/api/v1/rcafacil/opportunities/:id/activities` | Listar atividades da oportunidade |
| POST | `/api/v1/rcafacil/activities/:id/complete` | Concluir atividade |
| POST | `/api/v1/rcafacil/opportunities/:id/proposals` | Criar versão de proposta |
| GET | `/api/v1/rcafacil/opportunities/:id/proposals` | Listar versões |
| POST | `/api/v1/rcafacil/proposals/:id/submit` | Enviar para aprovação interna |
| POST | `/api/v1/rcafacil/proposals/:id/approve` | Aprovar (`actor` no corpo) |
| POST | `/api/v1/rcafacil/proposals/:id/reject` | Rejeitar |
| POST | `/api/v1/rcafacil/proposals/:id/send` | Pedir `email.send` ao Core |
| GET | `/api/v1/rcafacil/forecast` | Previsão ponderada por probabilidade |
| POST | `/api/v1/rcafacil/goals` | Criar meta por vendedor e período |
| GET | `/api/v1/rcafacil/goals` | Metas com atingimento |
| POST | `/api/v1/rcafacil/commissions/calculate` | Calcular comissões (`rateBps`) |
| GET | `/api/v1/rcafacil/commissions` | Comissões calculadas |
| GET | `/api/v1/rcafacil/visual-preferences` | Preferência visual resolvida do COLOR STUDIO |
| PUT | `/api/v1/rcafacil/visual-preferences` | Salvar `{ ambiente, modo }` no escopo do token |
| DELETE | `/api/v1/rcafacil/visual-preferences` | Restaurar o padrão oficial no escopo do token |

## COLOR STUDIO

A preferência visual é persistida neste aplicativo, nunca no Vision ou no Core.
A tabela `visual_preferences` usa RLS por `tenant_id`; o corpo nunca informa
tenant, aplicativo ou sujeito. Um token de pessoa grava no escopo `usuario`; um
token de máquina grava no escopo `aplicativo`. A resolução segue
**aplicativo > empresa > usuário > padrão oficial**, e o padrão é ausência de
`data-apc-ambiente`.

## Envio de e-mail

`POST .../proposals/:id/send` exige proposta aprovada. A chave de idempotência é
`rcafacil-<proposal_id>-v<versao>-send`, determinística. A resposta devolve
`execution_id` e `trace_id` do Core. O conector demo faz echo — nenhum e-mail
real é enviado.

## Validação

Suíte E2E com Core real na porta 55433, banco Core em 55432 e banco RCAFácil separado:
**10/10 testes aprovados**. Cobre autenticação via JWKS, isolamento entre
tenants, histórico de etapas, aprovação, envio pela capacidade do Core,
idempotência, comissões e previsão. As rotas GET usadas pelo frontend também
foram revalidadas nesta execução.

As rotas de domínio confiam no JWKS do Core para assinatura, audiência,
`app_id` e escopo `full`. Revogação imediata é aplicada pelo Core nas execuções
de capacidade; consulta de revogação por rota de domínio não foi inventada.
