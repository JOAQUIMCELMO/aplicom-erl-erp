# Backend APLICOM IAVENDAI

Fatia vertical de ERP empresarial: cadastro organizacional, plano de contas com
reclassificação histórica, lançamentos balanceados e estornos, inventário com
saldo por item/local, conciliação de extratos, fechamento periódico e relatórios
gerenciais. Segue o padrão do backend `oficina/backend/`: TypeScript ESM
NodeNext, servidor HTTP nativo (`node:http`) sem framework externo, Drizzle sobre node-postgres, JWKS remoto do APLICOM Core,
`zod` 4 e erros normalizados por `@aplicom/base`.

O prefixo HTTP é `/api/v1/iavendai`; somente `/health` é público. Cada requisição
usa o `tenant_id` da pessoa autenticada no Core. O banco é `aplicom_iavendai`,
com a role `iavendai_app` sem `BYPASSRLS` e RLS ENABLE/FORCE em todas as tabelas
de domínio. A migração `drizzle/0000_init.sql` é controlada por
`iavendai_schema_migrations` e pode ser reexecutada com segurança.

## Contrato de resposta

| Rota | Resposta |
|---|---|
| `POST /organizations` | `{ id, code, name, tenantId, createdAt }` |
| `GET /organizations` | array do formato acima |
| `POST /cost-centers`, `POST /departments` | `{ id, code, name, parentId, tenantId, createdAt }` |
| `POST /accounts` | `{ id, code, name, type, parentId, active, tenantId, createdAt }` |
| `GET /accounts` | array acima com `validFrom` e `validTo` |
| `POST /accounts/:id/reclassify` | `{ id, accountId, oldCode, newCode, validFrom, validTo, actor }` |
| `POST /journal-entries` | `{ id, entryDate, description, status, periodId, totalDebitCents, totalCreditCents, createdAt }` |
| `POST /journal-entries/:id/reverse` | os mesmos campos mais `reversesEntryId` (201) |
| `POST /inventory-items` | `{ id, sku, description, unitCostCents, createdAt }` |
| `POST /inventory-locations` | `{ id, code, description, createdAt }` |
| `POST /inventory-movements` | `{ id, itemId, locationId, kind, quantity, balanceAfter, createdAt }` |
| `GET /inventory-balances` | `[{ itemId, locationId, quantityOnHand }]` |
| `POST /statement-lines` | `{ id, statementDate, description, amountCents, externalReference, reconciled, createdAt }` |
| `POST /reconciliations` | `{ id, statementLineId, journalLineId, status, differenceCents, createdAt }` |
| `POST /reconciliations/:id/review` | `{ id, statementLineId, journalLineId, status, differenceCents, reviewedBy, reviewedAt }` |
| `POST /periods` | `{ id, code, startsAt, endsAt, closedAt, createdAt }` |
| `POST /periods/:id/close` | `{ id, code, startsAt, endsAt, closedAt, notifications:[{ executionId, traceId, connectorVersion, idempotencyKey }] }` |
| `GET /reports/balance-sheet` | `{ periodId, totalDebitCents, totalCreditCents, accounts:[{ accountId, code, name, balanceCents }], generatedAt }` |
| `GET /reports/income-statement` | `{ periodId, revenuesCents, expensesCents, resultCents, generatedAt }` |
| `GET /reports/cash-flow` | `{ periodId, inflowsCents, outflowsCents, netCents, generatedAt }` |
| `GET /visual-preferences` | `{ ambiente, modo, origem, escopoEscrita }` do COLOR STUDIO |
| `PUT /visual-preferences` | Salva `{ ambiente, modo }` no escopo do token |
| `DELETE /visual-preferences` | Restaura o padrão oficial no escopo do token |

Erros usam o envelope do `@aplicom/base`: `{ error: { code, message, details } }`
(com `success: false` e `trace_id`). Códigos locais: `ENTRY_UNBALANCED` (400),
`PERIOD_CLOSED` (400), `INSUFFICIENT_STOCK` (400), `ACCOUNT_INACTIVE` (400),
`CODE_CONFLICT` (409), `INVALID_STATE` (400) e, do catálogo universal,
`CAPABILITY_NOT_PUBLISHED` (403) e `CONNECTOR_UNAVAILABLE` (503).

## Regras de domínio

- Hierarquias com código único por tenant, pai no mesmo tenant e proibição de
  ciclos. Reclassificação é append-only (`old_code`/`new_code`, `valid_from` e
  `valid_to`) e a conta passa a vigorar com o código novo na data informada.
- Lançamentos exigem pelo menos duas linhas, débito = crédito em centavos
  inteiros, conta ativa e vigente na data e período aberto. Cabeçalho, linhas e
  evento entram na mesma transação; qualquer falha faz rollback. O estorno cria
  um novo lançamento compensatório com `reversesEntryId`, sem tocar no original.
- Inventário usa `SELECT ... FOR UPDATE` no saldo por item/local. `entry`
  incrementa; `exit` nunca deixa saldo negativo; `transfer` debita a origem e
  credita o destino atomicamente. Em todos os casos, `balanceAfter` é o saldo
  final de `locationId` (a origem na transferência); o saldo do destino pode ser
  consultado em `GET /inventory-balances`.
- Extratos são registrados explicitamente por `POST /statement-lines`: o Core
  não tem endpoint de extrato e nenhum é inventado. A conciliação calcula
  `|amountCents - (debitCents - creditCents)|`; divergência exige
  `POST /reconciliations/:id/review` com ator e nota.
- Fechamento bloqueia lançamentos retroativos (`entryDate <= endsAt` de período
  fechado) e chama **somente** `email.send` no Core, com chave idempotente
  `iavendai-periodo-<id>-close`. `executionId`, `traceId` e `connectorVersion`
  são gravados em `notifications` na mesma transição para `closed`. Se o Core
  falhar, o erro é `CONNECTOR_UNAVAILABLE` e o período permanece aberto.
- Balanço, DRE e fluxo de caixa são calculados somente a partir de linhas de
  lançamentos publicadas do tenant. No fluxo de caixa, entradas são débitos e
  saídas são créditos em contas do tipo `asset`.

## COLOR STUDIO

As rotas `GET`, `PUT` e `DELETE /api/v1/iavendai/visual-preferences` resolvem,
salvam e restauram a preferência visual na tabela `visual_preferences`, criada em
`drizzle/0001_preferencias_visuais.sql` com RLS `ENABLE`/`FORCE` e política
fail-closed por `tenant_id`. O corpo informa somente `{ ambiente, modo }`; tenant,
aplicativo e sujeito vêm do token. A precedência é
**aplicativo > empresa > usuário > padrão oficial**. Nenhum estado visual entra
no Vision ou no Core.

## Homologação (D17) e fronteira de integração

`fiscal.document_process` e `payment.charge` estão **a homologar**. As rotas
`POST /fiscal-documents` e `POST /payments/charge` passam por
`exigirHomologacao()` e devolvem sempre `403 CAPABILITY_NOT_PUBLISHED`, antes de
validar parâmetros ou corpo, sem chamar o Core, sem gravar `executions`, sem
alterar status e sem efeito externo. O uso de `capacidadeExecutavel()` de
`@aplicom/base` confirma que nenhuma das duas está publicada no catálogo.

A única integração executada de verdade é `email.send` (demo determinística do
Core). O vínculo com ERLPay é apenas metadado/capacidade descrito por
`dependenciasDe('APLICOM_IAVENDAI')`, sem chamada direta, URL, chave ou webhook
de fornecedor. Não há emissão fiscal real, cobrança, consulta de extrato
externo, upload, binário ou credencial de provedor neste backend. Nenhuma
coluna de tabela guarda token, segredo, senha, chave de API, cartão ou webhook.

## Comandos

```powershell
cd 'D:\Aplicom\APLICOM ERL\iavendai\backend'
npm install
npm run db:bootstrap   # uma vez, com IAVENDAI_BOOTSTRAP_URL de superusuário
npm run db:migrate     # reexecute: a segunda execução informa "já aplicada"
npm run build
npm test               # 12 testes E2E com Core real
```

Variáveis de ambiente: veja `.env.example`. Nesta máquina use o npm portátil:

```powershell
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install
```

As suítes usam somente o cluster isolado na porta `55432` (Core na porta
`55461`, backend na porta `3008`) e truncam tabelas: **nunca** aponte para
produção.

## Inventário de rotas

Rotas registradas no backend (prefixo do aplicativo omitido; `/health` é público).

| Método | Rota |
|---|---|
| DELETE | `/visual-preferences` |
| GET | `/accounts` |
| GET | `/cost-centers` |
| GET | `/departments` |
| GET | `/health` |
| GET | `/inventory-balances` |
| GET | `/organizations` |
| GET | `/reports/balance-sheet` |
| GET | `/reports/cash-flow` |
| GET | `/reports/income-statement` |
| GET | `/visual-preferences` |
| POST | `/accounts/:id/reclassify` |
| POST | `/accounts` |
| POST | `/cost-centers` |
| POST | `/departments` |
| POST | `/fiscal-documents` |
| POST | `/inventory-items` |
| POST | `/inventory-locations` |
| POST | `/inventory-movements` |
| POST | `/journal-entries/:id/reverse` |
| POST | `/journal-entries` |
| POST | `/organizations` |
| POST | `/payments/charge` |
| POST | `/periods/:id/close` |
| POST | `/periods` |
| POST | `/reconciliations/:id/review` |
| POST | `/reconciliations` |
| POST | `/statement-lines` |
| PUT | `/visual-preferences` |
