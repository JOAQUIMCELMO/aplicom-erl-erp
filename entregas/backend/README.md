# APLICOM ENTREGAS — backend

Pacote `@aplicom/entregas-backend`. Domínio de logística de última milha com
banco próprio `aplicom_entregas`, role `entregas_app` sem `BYPASSRLS`, RLS por
tenant e migrações versionadas em `drizzle/0000_init.sql` (tabela
`entregas_schema_migrations`). Prefixo `/api/v1/entregas`.

## Fronteira

Ficam aqui: zonas por CEP, opções locais de entrega, veículos, entregadores,
atribuição de rotas sem sobreposição, paradas ordenadas, checkpoints
append-only, comprovante textual, cancelamento e relatórios derivados.
Identidade, autorização, capacidades, segredos, idempotência de integração,
auditoria, medição e quota ficam no APLICOM Core.

WEBNETSHOP e CLASSIXMAIL são apenas metadado ou capacidade via Core: nenhum
código de outro aplicativo é importado. Nenhuma URL de transportadora, chave de
rastreio, token de API ou webhook é registrado. O campo `reference` da entrega é
opaco: não interpreta pedido de outro aplicativo.

## Regras de domínio

- Códigos de zona, opção, veículo, entregador e rota são únicos por tenant;
  violações de unique index viram `409 CODE_CONFLICT`.
- A placa legada `LLLNNNN` é convertida localmente para `LLLNLNN` (Mercosul),
  com `0→A … 9→J` no segundo número; nenhum serviço externo é consultado.
- `UNIQUE(tenant_id, idempotency_key)` em `deliveries` garante pedido único.
  Repetir a chave devolve a entrega original, sem segundo checkpoint e sem
  segundo e-mail.
- A atribuição lê entrega e rota com `SELECT ... FOR UPDATE`; a reserva de
  veículo/entregador em janela sobreposta é recusada com `409 ROUTE_CONFLICT`.
  Cada posição de parada só pode existir uma vez por rota.
- Checkpoints, comprovantes, notificações e eventos são append-only no banco.
- Cancelar entrega ou rota libera a atribuição e grava checkpoint; não dispara
  aviso externo. Nenhum status de "pago" existe neste domínio.
- Relatórios derivam apenas das entregas do tenant, agrupados por status, zona
  ou dia.

## Homologação (fail-closed)

`shipping.quote` e `tracking.query` estão a homologar (D17). Suas rotas chamam
`exigirHomologacao()` antes de validar parâmetros ou corpo e devolvem
`403 CAPABILITY_NOT_PUBLISHED` com `details.capability`. Não há chamada ao
Core, gravação em `executions`, gravação de estado ou mensagem de fornecedor na
resposta — inclusive quando o payload contém campos falsos de credencial.

A única integração executada é `email.send` (demo determinística do Core) na
saída da rota e na conclusão da entrega, com chaves `entregas-saida-<id>` e
`entregas-conclusao-<id>`, gravando `execution_id`/`trace_id` em `notifications`.

## COLOR STUDIO

As rotas `GET`, `PUT` e `DELETE /api/v1/entregas/visual-preferences` resolvem,
salvam e restauram a preferência visual na tabela `visual_preferences`, criada em
`drizzle/0001_preferencias_visuais.sql` com RLS `ENABLE`/`FORCE` e política
fail-closed por `tenant_id`. O corpo informa somente `{ ambiente, modo }`; tenant,
aplicativo e sujeito vêm do token. A precedência é
**aplicativo > empresa > usuário > padrão oficial**. Nenhuma cotação, rastreio ou
integração externa é acionada por essas rotas.

## Execução

```powershell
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

npm install
npm run db:bootstrap
npm run db:migrate
npm run build
npm test
```

A suíte sobe o Core real na porta `55469` e o backend na `3010`. Use apenas o
cluster isolado na porta `55432`; as suítes truncam tabelas. **Nunca** aponte
para produção.

## Inventário de rotas

Rotas registradas no backend (prefixo do aplicativo omitido; `/health` é público).

| Método | Rota |
|---|---|
| DELETE | `/visual-preferences` |
| GET | `/deliveries/:id` |
| GET | `/deliveries` |
| GET | `/delivery-options` |
| GET | `/drivers` |
| GET | `/health` |
| GET | `/reports/deliveries` |
| GET | `/routes/:id` |
| GET | `/routes` |
| GET | `/vehicles` |
| GET | `/visual-preferences` |
| GET | `/zones` |
| POST | `/deliveries/:id/assign` |
| POST | `/deliveries/:id/cancel` |
| POST | `/deliveries/:id/complete` |
| POST | `/deliveries/:id/fail` |
| POST | `/deliveries` |
| POST | `/delivery-options` |
| POST | `/drivers` |
| POST | `/routes/:id/cancel` |
| POST | `/routes/:id/start` |
| POST | `/routes` |
| POST | `/shipping/quotes` |
| POST | `/tracking/queries` |
| POST | `/vehicles` |
| POST | `/zones` |
| PUT | `/visual-preferences` |
