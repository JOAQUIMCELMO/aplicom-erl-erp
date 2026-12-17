# Inventário de dívidas técnicas — APLICOM Core

- **Data:** 2026-11-24 (revisão) · 2026-11-25 (validação executada) · 2026-11-27 (auditoria e correções C73–C81)
- **Escopo:** revisão file-a-file de 12 sessões do APLICOM Core, contratos e 12 aplicativos
- **Critério:** pontos não corrigidos são dívida explícita, nunca defeito escondido

> A contagem “12 aplicativos” é a da revisão de 24–27/11/2026: incluía a AIDIA
> como aplicativo e não incluía Clinic. A classificação vigente também tem 12
> aplicativos, mas com AIDIA como quinto serviço universal e APLICOM CLINIC como
> 12º app registrado, sem implementação nesta fatia. C76 registra a inclusão da
> APLICOM ENTREGAS, evento distinto da reclassificação atual.

## Correções aplicadas durante a revisão

| ID | Arquivo(s) | Correção |
|---|---|---|
| C00 | `src/db/schema.ts` | `connector_status` ganhou o valor `published`, usado pelo seed e pela camada 1 do PDP |
| C01 | `src/db/schema.ts`, `src/modules/auth/mfa.service.ts` | `user_mfa.tenant_id` adicionado; RLS da migração `0002` passa a compilar |
| C02 | `drizzle/0005_indexes.sql` | Índices duplicados removidos; Drizzle é a fonte única |
| C03 | `tests/e2e/fase1.test.ts` | `resetDb()` chamado no `beforeAll`; suíte repetível |
| C04 | 8 repositórios de aplicativos | Pastas `backend/` e `frontend/` criadas com `.gitkeep` |
| C05 | `README.md` raiz | Catálogo oficial dos 11 aplicativos e aviso CLASSIX ≠ APLICOM Vision |
| C06 | `src/server/routes/auth.routes.ts` | Token apresentado em `/auth/mfa/verify` é revogado |
| C07 | `src/server/routes/execute.routes.ts` | `Idempotency-Key` divergente entre header e corpo é rejeitada |
| C08 | `src/config/env.ts`, `.env.example` | `EXECUTE_TIMEOUT_MS` removido; timeout vem do catálogo |
| C09 | `aplicom/src/errors/codes.ts` | `CONNECTOR_INACTIVE` passou de 503 para 403, mantendo `retryable: false` |
| C10 | `outbox.publisher.ts`, `outbox.worker.ts`, `env.ts`, `.env.example` | Publicador HTTP com HMAC, retry com backoff, estados `failed`/`dead`; sem URL os eventos ficam `pending` |
| C11 | `auth.routes.ts`, `seed.ts`, `fase1.test.ts`, `mfa.service.ts` | `application_id` obrigatório no login, validado contra app ativo e vínculo com o tenant; teste 8 passa pelo MFA |
| C12 | `password.service.ts`, `auth.routes.ts`, `seed.ts`, `package.json` | Argon2id (`@node-rs/argon2`, 19 MiB/t=2/p=1) para senha e segredo de aplicativo; sem fallback SHA-256 |
| C13 | `secret-provider.ts`, `mfa.service.ts`, `seed.ts`, `tests/setup.ts` | Segredo TOTP cifrado com AES-256-GCM usando `SECRETS_ENCRYPTION_KEY`; leitura falha fecha em `UNAUTHORIZED` |
| C14 | `rate-limit.service.ts`, `auth.routes.ts`, `schema.ts`, `0006_auth_rate_limits.sql`, contratos e OpenAPI | Limite atômico em PostgreSQL em `/token`, `/login` e `/mfa/verify`, com código `RATE_LIMITED` (429) |
| C15 | `execute.service.ts`, `audit.service.ts`, `fase1.test.ts` | Auditoria de negação do PDP e falha de conector em transação separada; comentário da transação corrigido |
| C16 | `parameters.validator.ts`, `execute.service.ts`, `package.json` | Ajv valida `parameters` contra o `inputSchema` do catálogo após o PDP e antes do conector |
| C17 | `version.validator.ts`, `execute.service.ts`, `fase1.test.ts` | Versão publicada no catálogo é a autoridade; divergência do conector falha com `INTERNAL_ERROR` |
| C18 | `idempotency.service.ts`, `0007_idempotency_sha256.sql`, `idempotency.test.ts` | `hashRequest()` usa SHA-256 (64 hex); registros com hash antigo são descartados na migração |
| C19 | `executions.routes.ts`, `fase1.test.ts` | `/executions` devolve o `error_code` gravado; código desconhecido cai em `INTERNAL_ERROR` |
| C20 | `execute.service.ts`, `tables.layer.ts`, `quota.service.ts`, `seed.ts`, `fase1.test.ts` | `finished_at` e `duration_ms` preenchidos só na conclusão; camada 2 do PDP exige contador da janela vigente |
| C21 | `execute.request.ts`, `trace.middleware.ts`, `execute.routes.ts`, `shared/trace.ts` | `trace_id` validado em corpo e cabeçalho por um único padrão (1–128 caracteres, sem espaços/controles) |
| C22 | `error-normalizer.ts`, `error-normalizer.test.ts` | Erros 4xx do Fastify viram `INVALID_REQUEST`; log de erro desconhecido registra só `trace_id` |
| C23 | `capability.service.ts`, `fase1.test.ts` | Catálogo respeita `deleted_at`; plano ativo é obrigatório e sua ausência nega com `CAPABILITY_NOT_PUBLISHED` |
| C24 | `capability.service.ts`, `fase1.test.ts` | Operação canônica exige uma única ativa; legado resolve pela operação; formas misturadas ou vazias são `INVALID_REQUEST` |
| C25 | `runtime.ts`, `seed.ts`, `version-probe.connector.ts`, `fase1.test.ts` | `registrarConector()` recusa código já registrado; teste A08 usa catálogo e conector separados |
| C26 | `connector.interface.ts`, `timeout.ts`, `execute.service.ts`, `echo.connector.ts` | `withTimeout()` entrega `AbortSignal` ao conector e aborta a operação original ao expirar |
| C27 | `capability.service.ts`, `fase1.test.ts` | `timeout_ms` do catálogo aceito somente entre 1 e 15.000 ms; valores inválidos negam com `CAPABILITY_NOT_PUBLISHED` |
| C28 | `revocation.service.ts`, `cleanup.worker.ts`, `0008_revocation_cleanup.sql`, `main.ts` | `isRevoked()` ignora entradas expiradas; worker horário remove revogações e idempotências vencidas |
| C29 | `env.ts`, `env.test.ts`, `.env.example` | Variáveis inteiras validadas no bootstrap: `PORT` 1–65535 e retenção mínima de 1825 dias |
| C30 | contratos, rotas, `execute.service.ts`, `0009_execution_capability_snapshot.sql`, OpenAPI | Fim do 202 e do `requested_at`; `success: true`; snapshot do nome da capacidade; `data` e `input_redacted` na consulta |
| C31 | `pdp.ts`, `pdp.test.ts` | Divergência chamada via namespace do módulo: o spy do teste intercepta a chamada real. |
| C32 | `secret-provider.ts`, `mfa.service.ts`, `seed.ts`, `secret-provider.test.ts` | HKDF por tenant + AAD no GCM; referência v2 com prefixo; leitura v1 legada mantida |
| C33 | `tables.layer.ts`, `rules.layer.ts`, `fase1.test.ts` | Camada 2 troca `app_capabilities` (catálogo global) por `app_tenants` ativo sob RLS |
| C34 | `seed.ts`, `echo.connector.ts`, `echo.connector.test.ts`, `fase1.test.ts` | `message` limitado a 4096 caracteres no catálogo e no conector demo |
| C35 | `fault-injection.ts`, `pdp.test.ts` | Gatilho de divergência restrito à allowlist `development`, `test`, `homologacao` |
| C36 | `aplicom/src/**` | Imports relativos com extensão `.js`, exigidos por `moduleResolution: NodeNext` |
| C37 | `aplicom-core/src/**`, `aplicom-core/tests/**` | Extensão `.js` nos imports relativos (43 + 18 arquivos; 189 imports) |
| C38 | `server/types.ts`, `server/middleware/auth.middleware.ts`, `execute.service.ts` | `AuthContext` normalizado uma única vez no hook: claims JWT `snake_case` viram `camelCase` no domínio; antes, `request.auth.tenantId` era `undefined` |
| C39 | `modules/execution/parameters.validator.ts` | Import nomeado `{ Ajv }`, construtível sob NodeNext/CJS |
| C40 | `db/tenant-transaction.ts`, `audit.service.ts`, `idempotency.service.ts`, `ledger.service.ts`, `quota.service.ts`, `execute.service.ts` | Tipo `TenantTransaction` compartilhado; transações do Drizzle deixam de ser tratadas como `NodePgDatabase` |
| C41 | `modules/execution/timeout.ts`, `timeout.test.ts` | `reject()` da timeout acontece antes do `abort()`: o ouvinte do conector não mascara o `EXECUTION_TIMEOUT` (504) |
| C42 | `error-normalizer.test.ts`, `secret-provider.test.ts` | Testes corrigidos: `application/xml` é content-type não suportado; tag GCM adulterada por bit (truncar 15 bytes é válido em GCM) |
| C43 | `drizzle/0000_sturdy_starfox.sql`, `drizzle/meta/*`, `drizzle/0008_revocation_cleanup.sql` | DDL gerado do schema Drizzle para banco novo; índice da migração 0008 passa a `IF NOT EXISTS` |
| C44 | `auth.routes.ts`, `fase1.test.ts` | M19 fechado: `/mfa/verify` exige `scope = mfa_pending`; token `full` recebe 401 `UNAUTHORIZED` |
| C45 | `scripts/bootstrap.ts`, `scripts/migrate.ts`, `drizzle/0001_roles.sql`, `package.json`, `.env.example`, `tsconfig.json` | Bootstrap privilegiado separado (`npm run db:bootstrap`): cria roles, senhas, BYPASSRLS e privilégios de schema; migrações passam a rodar como `aplicom_operator` e `0001` vira verificação fail-closed |
| C46 | `README.md`, `aplicom-core/README.md` | Documentação alinhada ao bootstrap e ao Argon2id; removida a instrução inválida de copiar `.env` e o aviso obsoleto de npm quebrado |
| C47 | 11 `SPEC.md` | `email.send` passa a ser descrito como demo determinística do Core (echo), não envio real; nenhuma capacidade "a homologar" é apresentada como disponível |
| C48 | `aplicom-vision/package.json`, `aplicom-vision/tsconfig.json`, `aplicom-vision/src/index.ts` | Pacote compilável (`npm run build`), `main`/`types`/`exports` apontando para `dist/`; import com extensão `.js` |
| C49 | `rcafacil/SPEC.md`, `classixquesty/SPEC.md`, `entregas/SPEC.md`, `oficina/SPEC.md`, `aplicom-vision/layout/README.md` | Correções de pontuação, nomenclatura e grafia |
| C50 | `contracts/http/execute.response.ts`, `shared/envelope.ts`, `execute.service.ts`, 2 cópias do OpenAPI, `envelope.test.ts` | `ExecuteResponse.execution_id`: o chamador da capacidade agora recebe o identificador da execução, exigido pelo CA-RCAFACIL-003 |
| C51 | `rcafacil/backend/**` | Backend do RCAFácil implementado como fatia vertical: domínio, banco exclusivo com RLS, JWKS do Core, cliente de capacidades e 10 testes E2E com Core real |
| C52 | `README.md` raiz, `rcafacil/README.md`, `rcafacil/SPEC.md`, `GUIA_EXECUCAO.md` | Documentação do backend do RCAFácil, do `execution_id` e da validação 84/84 + 10/10 |
| C53 | `aplicom-vision/src/design/{regras,padrao,validacao}.ts`, `index.ts`, `bin/validar.js`, `package.json`, READMEs | Padrão pré-definido `APLICOM_V1`, 17 regras por detalhe, validação programática e CLI `aplicom-vision-validar`; pacote segue sem API, tenant ou credencial |
| C54 | `rcafacil/frontend/**` | Frontend completo: login/MFA pelo Core, funil, atividades, propostas, metas e comissões; sem CSS local e sem segredo no navegador; 29 testes (1 E2E real) |
| C55 | `rcafacil/backend/src/server/routes.ts`, `src/domain/opportunities.ts` | Leitura de oportunidade por ID e listagens para o frontend; backend revalidado com 10/10 E2E |
| C56 | `README.md` raiz, `GUIA_EXECUCAO.md` §12, `rcafacil/README.md`, `rcafacil/SPEC.md`, `REVISAO_FASE2.md`, `rcafacil/frontend/README.md` | Documentação do padrão pré-definido, da fronteira do frontend e da validação final; escopo da revogação D5 registrado sem promessa falsa |
| C57 | `aplicom-vision/{bin/validar.js,src/design/{regras,validacao,tokens}.ts,src/index.ts,design/theme.css,layout/shell.css,tests/padrao.test.ts}`, `rcafacil/frontend/tests/unit/padrao.test.ts` | Validador passa a usar evidência real: CSS importados, cores normalizadas por identidade/alfa e classes interpoladas resolvidas (`visual.*`, `layout.*`, `shellRegions.*`, `densities.*`); catálogo de classes publicadas inclui shell/densidade, sem breakpoints; frontend passa a 0 não verificáveis |
| C58 | `aplicom/**`, `aplicom-core/**`, `rcafacil/backend/**`, `aplicom-vision/**`, `rcafacil/frontend/**`, READMEs e SPEC | Base `@aplicom/base` criada com motor de regras universais, contratos absorvidos e remoção de `@aplicom/contracts`; orquestradores (base, Core, Vision, Back) distinguidos de aplicativos; perfil do RCAFácil e seu segundo backend registrados; CLASSIXMATRIX renomeado para APLICOM Vision; Core e RCAFácil revalidados |
| C59 | `aplicom/src/motor/{aplicativos,capacidades,perfis}.ts`, `aplicom/tests/motor.test.ts`, `convens/**`, README raiz, `GUIA_EXECUCAO.md`, `REVISAO_FASE2.md` | APLICOM CONVENS adicionado como 12º aplicativo, com perfil isolado, dependências por metadado/capacidade e `whatsapp.send` a homologar; integração tipo Bolten não apresentada como real |
| C60 | `aplicom-back/**`, README raiz, `GUIA_EXECUCAO.md`, `REVISAO_FASE2.md` | Diretório do APLICOM Back criado como orquestrador de dados; padrão `APLICOM_DADOS_V1`, modelo SQL, validador com 6 testes e distinção entre tabelas globais e tabelas sob RLS; migrações atuais de Core e RCAFácil aprovadas sem violações |
| C61 | `aplicom/src/motor/aplicativos.ts`, `aplicom/tests/motor.test.ts`, `rcafacil/**`, `aplicom-core/src/**`, README raiz, `GUIA_EXECUCAO.md`, `REVISAO_FASE2.md` | RCA renomeado para APLICOM RCAFácil em catálogo, código, pacote, pasta, rotas, variáveis e documentação; `APLICOM_RCA` mantido como alias de migração e canonicalizado na base, no Core e no backend do RCAFácil, junto de banco `aplicom_rca`, role `rca_app` e credencial legada |
| C62 | `aplicom-core/tests/helpers/{db,seed}.js`, diretório temporário do rename | Limpeza: removidos os `.js` duplicados dos helpers do Core após comprovação de que as suítes resolvem os `.ts`; apagados logs, scripts e backups temporários do rename e caches `.vite`; preservados somente PostgreSQL e npm portátil em uso |
| C63 | `GUIA_EXECUCAO.md`, `aplicom-core/src/main.ts` | Revisão geral: esclarecido que a fronteira de imports vale para código de produção e que E2E pode usar bancada de testes; corrigida a atribuição da criação de roles ao `db:bootstrap`; normalizado o log de falha do bootstrap do Core para mensagem, sem objeto bruto |
| C64 | `aplicom/src/motor/perfis.ts`, `aplicom/tests/motor.test.ts`, `aplicom-core/tests/helpers/seed.ts`, `classixmail/backend/**`, `classixmail/frontend/**`, READMEs e SPEC | Segunda fatia vertical APLICOM CLASSIXMAIL: perfil na base, app/credencial/permissão/quota no seed do Core, backend com banco próprio, RLS, idempotência e `email.send`, frontend somente com APLICOM Vision; 9/9 e 35/35 testes |
| C65 | `aplicom/src/motor/perfis.ts`, `aplicom/tests/motor.test.ts`, `aplicom-core/tests/helpers/seed.ts`, `classixpay/backend/**`, `classixpay/frontend/**`, READMEs e SPEC | Terceira fatia vertical APLICOM CLASSIXPAY com fail-closed de `payment.charge`/`payment.refund`/`payment.webhook_ingest`: perfil na base, credencial e `email.send` no seed, domínio próprio com RLS e frontend com aviso de homologação |
| C66 | `aplicom/src/motor/perfis.ts`, `aplicom/tests/motor.test.ts`, `aplicom-core/tests/helpers/seed.ts`, `convens/backend/**`, `convens/frontend/**`, READMEs e SPEC | Quarta fatia vertical APLICOM CONVENS com fail-closed de `whatsapp.send`/`payment.charge` e integração tipo Bolten: perfil com LGPD e vínculo por metadado, credencial e `email.send` no seed, domínio próprio com RLS e frontend com aviso de homologação |
| C67 | `aplicom/src/motor/capacidades.ts`, `aplicom/src/motor/perfis.ts`, `aplicom/tests/motor.test.ts`, `aplicom-core/tests/helpers/seed.ts`, `classixquesty/backend/**`, `classixquesty/frontend/**`, READMEs e SPEC | Quinta fatia vertical APLICOM CLASSIXQUESTY com fail-closed de `survey.create`/`notification.push`: capacidade `notification.push` catalogada a homologar, perfil com formulários/respostas/LGPD, credencial e `email.send` no seed, domínio próprio com RLS e frontend com aviso de homologação |
| C68 | `aplicom/src/motor/perfis.ts`, `aplicom/tests/motor.test.ts`, `aplicom-core/tests/helpers/seed.ts`, `classixpresto/backend/**`, `classixpresto/frontend/**`, READMEs e SPEC | Sexta fatia vertical APLICOM CLASSIXPRESTO com fail-closed de `fiscal.document_process`/`payment.refund`: perfil com alçadas, adiantamentos e lote contábil, credencial e `email.send` no seed, domínio próprio com RLS e frontend com aviso de homologação |
| C69 | `aplicom/src/motor/capacidades.ts`, `aplicom/src/motor/perfis.ts`, `aplicom/tests/motor.test.ts`, `aplicom-core/tests/helpers/seed.ts`, `oficina/backend/**`, `oficina/frontend/**`, READMEs e SPEC | Sétima fatia vertical APLICOM OFICINA com placa canônica LLLNLNN, conversão 0→A…9→J, histórico e fail-closed de `vehicle.data_query`/`fiscal.document_process`: perfil com OS, agenda, estoque e inspeções, credencial e `email.send` no seed, domínio próprio com RLS e frontend com aviso de homologação |
| C70 | `aplicom/src/motor/perfis.ts`, `aplicom/tests/motor.test.ts`, `aplicom-core/tests/helpers/seed.ts`, `iavendai/backend/**`, `iavendai/frontend/**`, READMEs e SPEC | Oitava fatia vertical APLICOM IAVENDAI com lançamentos balanceados append-only, reclassificação histórica, inventário sem saldo negativo, conciliação com revisão humana, fechamento e relatórios, e fail-closed de `fiscal.document_process`/`payment.charge`: credencial e `email.send` no seed, domínio próprio com RLS e frontend com aviso de homologação |
| C71 | `aplicom/src/motor/perfis.ts`, `aplicom/tests/motor.test.ts`, `aplicom-core/tests/helpers/seed.ts`, `webnetshop/backend/**`, `webnetshop/frontend/**`, READMEs e SPEC | Nona fatia vertical WEBNETSHOP com catálogo publicado de forma controlada, preços vigentes, carrinho por sessão, checkout atômico/idempotente com estoque sob `FOR UPDATE`, pedido `pending_payment`, cancelamento/devolução com estoque compensatório, frete local, relatórios e fail-closed de `payment.charge`/`payment.refund`/`shipping.quote`: credencial e `email.send` no seed, domínio próprio com RLS e frontend com aviso de homologação |
| C72 | `aplicom/src/motor/perfis.ts`, `aplicom/tests/motor.test.ts`, `aplicom-core/tests/helpers/seed.ts`, `entregas/backend/**`, `entregas/frontend/**`, READMEs e SPEC | Décima fatia vertical APLICOM ENTREGAS com cobertura por CEP, opções locais, frota com placa convertida para Mercosul, rotas sem sobreposição sob `FOR UPDATE`, pedido idempotente com referência opaca, checkpoints, comprovante, cancelamento e relatórios, e fail-closed de `shipping.quote`/`tracking.query`: credencial e `email.send` no seed, domínio próprio com RLS e frontend com aviso de homologação |
| C73 | `aplicom-core/package.json`, `aplicom-core/package-lock.json` e `*/backend/package.json`/`package-lock.json` | `drizzle-orm` atualizado de 0.44.7 para `^0.45.4` no Core e nos dez backends, eliminando o alerta GHSA-gpj5-g38j-94v9 (SQL injection por identificador mal escapado); `npm audit --omit=dev` passa sem vulnerabilidades |
| C74 | `aplicom/src/motor/capacidades.ts` | Descrições de capacidades `a_homologar` deixam de afirmar que o gateway, o rastreio, a cotação, o modelo de IA ou o embedding são "homologados"; todas passam a exigir documentação oficial e autorização ERL na própria descrição |
| C75 | `aplicom-core/scripts/migrate.ts`, `GUIA_EXECUCAO.md` | Migrações do Core passam a ter tabela de controle `aplicom_schema_migrations`, transação por arquivo e baseline seguro para bancos já migrados até `0009`; reexecutar `db:migrate` não reaplica `CREATE POLICY`, grants ou índices |
| C76 | `aplicom-core/INVENTARIO_DIVIDAS.md` | Escopo documental atualizado de 11 para 12 aplicativos após a inclusão da APLICOM ENTREGAS |
| C77 | `aplicom-core/src/modules/auth/session.service.ts`, `aplicom-core/src/modules/auth/sso.provider.ts`, `aplicom-core/src/modules/registry/classification.service.ts`, `aplicom-core/src/modules/registry/promotion.service.ts` e artefatos `dist` correspondentes | Quatro módulos órfãos removidos: nenhum import, teste ou documento os alcançava; a lógica vigente de sessão, SSO e classificação/promoção está em rotas e serviços efetivamente usados pelo Core |
| C78 | `package.json` e `package-lock.json` de base, Core, Vision, dez backends e dez frontends | `vitest` atualizado para `5.1.2` em todos os pacotes, eliminando os alertas críticos de RCE em `@vitest/mocker` e `tinypool` sem alterar as suítes (base 20/20 e CLASSIXMAIL frontend 35/35 validados) |
| C79 | `package.json` e `package-lock.json` dos dez frontends | `happy-dom` atualizado para `21.0.4`, eliminando alerta crítico de escape de VM/RCE, SSRF e falsificação de cookies; suíte do CLASSIXMAIL frontend validada em 35/35 |
| C80 | `aplicom-core/package.json` e `aplicom-core/package-lock.json` | Override do `esbuild` aninhado em `@esbuild-kit/core-utils` para `^0.25.4`, eliminando o alerta moderado do servidor de desenvolvimento do `drizzle-kit`; `npm run db:generate` continua informando "No schema changes" |
| C81 | `aplicom-back/package-lock.json` | Lockfile do orquestrador de dados criado com `npm install --package-lock-only`, permitindo `npm audit --omit=dev` sem erro `ENOLOCK` |

`CONNECTOR_INACTIVE` agora significa "não habilitado para esta empresa" (403).
`CONNECTOR_UNAVAILABLE` continua significando "indisponibilidade temporária" (503, `retryable: true`).

Total: **82 correções aplicadas** (C00–C81) e **0 dívidas abertas**.

O outbox agora publica de fato quando `OUTBOX_PUBLISHER_URL` e `OUTBOX_PUBLISHER_SECRET` estão definidos;
o segredo fica somente no backend e a assinatura `x-aplicom-signature` usa HMAC-SHA256. Sem URL, nenhum
evento é marcado como publicado — o estado permanece `pending`, sem simulação de entrega.

Senhas e segredos de aplicativo usam Argon2id; hashes SHA-256 antigos são rejeitados, sem compatibilidade
insegura. O segredo TOTP agora é gravado como referência `iv:tag:ciphertext` com `SECRETS_ENCRYPTION_KEY`.
Registros legados em claro não são lidos como segredo — a verificação falha fecha em `UNAUTHORIZED`.

O rate limit usa identificador em hash e UPSERT atômico: 10 tentativas/minuto em `/token` e `/login`,
5 a cada 5 minutos em `/mfa/verify`. O código `RATE_LIMITED` (429, retryable) foi adicionado aos contratos
e às duas cópias do OpenAPI.

Negações do PDP e falhas de conector gravam `services.execute.denied` e `services.execute.failed`
em transação separada, sobrevivendo ao rollback da execução. A execução com falha ainda é revertida;
o que permanece é o registro de auditoria com `trace_id`.

Os parâmetros são validados com Ajv contra o `inputSchema` publicado no catálogo, depois do PDP
(para não expor o schema a quem não tem permissão) e antes do conector. O detalhe devolvido ao
cliente contém apenas campo e regra — nunca o valor recebido.

A versão da resposta e da auditoria vem sempre do catálogo. Se o conector devolver versão diferente,
a execução falha com `INTERNAL_ERROR`, gera `services.execute.failed` e é revertida.

O hash de idempotência agora é SHA-256 sobre a serialização estável. A migração `0007` descarta
registros gravados com o algoritmo antigo (8 hex); reenvios legítimos não conflitam após a atualização.

A consulta de execução usa o `error_code` gravado para montar código, mensagem e `retryable`.
Texto que não pertence ao catálogo de erros é normalizado para `INTERNAL_ERROR`, sem vazamento.

Execuções entram `running` sem `finished_at`; conclusão grava `finished_at` e um único `duration_ms`,
usado tanto no banco quanto na resposta. A camada 2 do PDP e o `consumirQuota()` compartilham
`janelaAtual()`: contador de mês antigo é negado, e o seed deixou de usar datas fixas.

O `trace_id` segue um único padrão em contrato, cabeçalho e execução: 1 a 128 caracteres
alfanuméricos com ponto, hífen ou sublinhado. Cabeçalho inválido recebe 400 com um trace gerado,
de modo que a resposta de erro também seja rastreável.

Erros 4xx do Fastify (content-type, `bodyLimit`) são `INVALID_REQUEST`, nunca 500. O log de erro
não classificado registra apenas o `trace_id` — sem mensagem, código ou stack que possam expor dados.

O resolvedor de capacidade ignora registros excluídos e exige um `service_plans` ligado a um plano
ativo. Sem essa oferta, a capacidade é negada com `CAPABILITY_NOT_PUBLISHED` — nunca com
`QUOTA_EXCEEDED` por `includedLimit = 0`.

Na forma canônica, o Core aceita apenas uma operação ativa por capacidade; zero ou duas são
ambiguidade do catálogo e resultam em `CAPABILITY_NOT_PUBLISHED`. Na forma legada, a operação
informada escolhe a capacidade. Misturar as duas formas ou não informar nenhuma é `INVALID_REQUEST`.

O registry de conectores é imutável: `registrarConector()` recusa código duplicado. O teste de versão
divergente (A08) usa agora um conector e uma capacidade próprios no catálogo — sem trocar o
`demo_echo` em runtime.

`withTimeout()` recebe uma fábrica e entrega `AbortSignal` ao conector: ao expirar, o sinal é abortado
antes do `Promise.race` rejeitar. Conectores canceláveis podem encerrar chamadas em andamento; o
limite é cooperativo (JavaScript não interrompe uma promise arbitrária).

O `timeout_ms` publicado no catálogo é validado no resolvedor: somente inteiros de 1 a 15.000.
Valores zerados, negativos ou excessivos são recusados com `CAPABILITY_NOT_PUBLISHED`, sem
correção silenciosa nem timeout imediato.

Revogações são consideradas apenas até `expires_at`; um worker horário remove revogações e registros
de idempotência vencidos. A migração `0008` cria o índice de expiração e faz a limpeza inicial.

Variáveis inteiras são validadas no bootstrap: ausência usa o padrão, mas valor inválido aborta a
inicialização. `PORT` vai de 1 a 65535 e `AUDIT_RETENTION_DAYS` nunca fica abaixo de 1825 (D20).

Contrato e implementação alinhados: a execução é sempre síncrona (200), `success` é literal `true`,
`requested_at` não é aceito, e `/executions` devolve o nome histórico da capacidade, o `data` do
snapshot e os parâmetros redigidos.

O PDP chama `registrarDivergencia` pelo namespace do módulo, para que o spy do teste
intercepte exatamente a função usada em produção.

O cofre deriva uma chave HKDF-SHA256 por tenant a partir da chave mestra única e usa o
tenant como AAD do AES-256-GCM. Toda gravação nova produz `v2:<tenant>:<iv>:<tag>:<ciphertext>`;
uma referência v2 só abre com o tenant que a criou. Referências v1 antigas continuam legíveis
pela chave mestra, sem AAD, até serem regravadas.

`app_capabilities` permanece como catálogo global (sem `tenant_id`) conforme D19; a camada 1 a lê
com a role administrativa. A camada 2 não consulta mais esse catálogo: passou a exigir vínculo ativo
em `app_tenants`, tabela com `tenant_id` sob RLS. Assim, toda negação da camada 2 é fail-closed.

O parâmetro `message` do conector demo tem no máximo 4096 caracteres: o limite está no
`inputSchema` publicado e é repetido no conector como defesa em profundidade. Ambientes fora da
allowlist `development`, `test` e `homologacao` — inclusive produção — nunca ativam o gatilho
determinístico de divergência.

## Dívidas abertas

Nenhuma. M19 foi fechada na C44: o middleware continua permitindo o caminho, mas a rota
valida o `scope` e devolve 401 para tokens já completos.

## Decisões avaliadas e mantidas

- Divergência do PDP gravada em transação separada: o registro sobrevive ao rollback, o que é correto para segurança.
- `negar()` da camada 2 sempre devolve `NOT_ENTITLED`: evita vazar detalhe de infraestrutura.
- Gatilho determinístico de divergência desligado em produção por `isProduction()`.
- `tenant_id` no corpo do login: ainda não existe token; D2 passa a valer depois do login.
- `data: null` em `/executions`: escolha conservadora de não devolver parâmetros redigidos.
- Duplicação das duas camadas do PDP: intencional, é a base da detecção de divergência (D7).

## Validação executada em 2026-11-25

- `npm install` concluído em `aplicom` e `aplicom-core` com npm portátil 10.9.2
  (o npm global está corrompido: `@npmcli/config` sem `definitions.js`). A instalação global
  não foi alterada.
- `npm run build` passa nos dois pacotes, sem erros de TypeScript.
- PostgreSQL 17 em cluster isolado (`C:\Users\joaqu\AppData\Local\Temp\opencode\pgdata`, porta
  55432): banco `aplicom` recriado do zero, `db:bootstrap` executado como superusuário
  (duas vezes, confirmando idempotência), migrações `0000`–`0009` aplicadas como
  `aplicom_operator`. Conferência: `aplicom_app` sem `BYPASSRLS`, `aplicom_operator` com.
- `npm test`: **14 arquivos, 84 testes aprovados**, incluindo **36 testes E2E** com banco real
  (autenticação, MFA, PDP, idempotência, outbox, auditoria, quota, contrato híbrido e versão).
- O cluster de teste é temporário; a suíte chama `resetDb()` e nunca deve apontar para produção.
- Banco `aplicom_rca` criado no mesmo cluster; `rca_app` sem `BYPASSRLS`, bootstrap e migração
  `0000_init.sql` executados. `npm install`, `npm run build` e `npm test` no backend do RCAFácil:
  **10/10 testes E2E aprovados** com Core real na porta 55433 (JWKS, RLS, histórico, aprovação,
  `email.send` com `execution_id`, idempotência, comissões e previsão).
- Banco `aplicom_classixmail` criado no mesmo cluster; `classixmail_app` sem `BYPASSRLS`,
  bootstrap e migração `0000_init.sql` executados. `npm install`, `npm run build` e `npm test`
  no backend do CLASSIXMAIL: **9/9 testes E2E aprovados** com Core real na porta 55437
  (JWKS, RLS, verificação de domínio, aprovação de template, opt-out, idempotência e
  `execution_id`/`trace_id`).
- Banco `aplicom_classixpay` criado no mesmo cluster; `classixpay_app` sem `BYPASSRLS`,
  bootstrap e migração `0000_init.sql` executados. `npm install`, `npm run build` e
  `npm test` no backend do CLASSIXPAY: **13/13 testes E2E aprovados** com Core real
  na porta 55441 (bloqueio fail-closed sem `executions`, idempotência, reembolso
  limitado, aviso por `email.send`, isolamento por tenant, conciliação, disputas e
  ausência de rota de webhook).
- Banco `aplicom_convens` criado no mesmo cluster; `convens_app` sem `BYPASSRLS`,
  bootstrap e migração `0000_init.sql` executados. `npm install`, `npm run build` e
  `npm test` no backend do CONVENS: **10/10 testes E2E aprovados** com Core real
  na porta 55445 (consentimento e anonimização LGPD, vínculo por metadado, bloqueio
  fail-closed sem `executions`, aviso por `email.send`, catálogo, pedido, isolamento
  por tenant e ausência de webhook).
- Banco `aplicom_classixquesty` criado no mesmo cluster; `classixquesty_app` sem
  `BYPASSRLS`, bootstrap e migração `0000_init.sql` executados (segunda execução
  reportou "já aplicada"). `npm install`, `npm run build` e `npm test` no backend
  do CLASSIXQUESTY: **10/10 testes E2E aprovados** com Core real na porta 55449
  (formulários versionados, convite real por `email.send`, bloqueio de
  `survey.create`/`notification.push` sem `executions`, submissão única,
  consentimento, prazo vencido, anonimato sem exposição de participante ou IP,
  mínimo amostral, LGPD e isolamento por tenant).
- Banco `aplicom_classixpresto` criado no mesmo cluster; `classixpresto_app` sem
  `BYPASSRLS`, bootstrap e migração `0000_init.sql` executados (segunda execução
  reportou "já aplicada"). `npm install`, `npm run build` e `npm test` no backend
  do CLASSIXPRESTO: **10/10 testes E2E aprovados** com Core real na porta 55453
  (política de alçada, aprovação automática e registrada, notificação real por
  `email.send`, bloqueio de `fiscal.document_process`/`payment.refund` sem
  `executions`, adiantamento com baixa, fechamento e exceção, lote contábil,
  eventos e isolamento por tenant). Verificação direta: 9 tabelas com RLS
  `ENABLE + FORCE`, 36 grants, 5 triggers append-only e nenhuma coluna de
  credencial fiscal, bancária ou de cartão.
- Validação final encadeada em 27/11/2026: 80 etapas, 0 falhas — build de
  `aplicom`, `vision`, `aplicom-core`, `rcafacil/backend`, `rcafacil/frontend`,
  `classixmail/backend`, `classixmail/frontend`, `classixpay/backend`,
  `classixpay/frontend`, `convens/backend`, `convens/frontend`,
  `classixquesty/backend`, `classixquesty/frontend`, `classixpresto/backend`,
  `classixpresto/frontend`, `oficina/backend`, `oficina/frontend`,
  `iavendai/backend`, `iavendai/frontend`, `webnetshop/backend`,
  `webnetshop/frontend`, `entregas/backend` e `entregas/frontend` com exit 0;
  20/20 testes da base, 84/84 do Core, 10/10 do RCAFácil, 9/9 do Vision, 30/30 do
  frontend do RCAFácil, 9/9 do CLASSIXMAIL, 35/35 do frontend do CLASSIXMAIL,
  13/13 do CLASSIXPAY, 43/43 do frontend do CLASSIXPAY, 10/10 do CONVENS, 43/43
  do frontend do CONVENS, 10/10 do CLASSIXQUESTY, 43/43 do frontend do
  CLASSIXQUESTY, 10/10 do CLASSIXPRESTO, 44/44 do frontend do CLASSIXPRESTO,
  12/12 da OFICINA, 39/39 do frontend da OFICINA, 12/12 do IAVENDAI, 47/47 do
  frontend do IAVENDAI, 12/12 da WEBNETSHOP, 47/47 do frontend da WEBNETSHOP,
  12/12 da APLICOM ENTREGAS e 47/47 do frontend da APLICOM ENTREGAS. Duas cópias
  do OpenAPI com hash SHA-256 idêntico
  `23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`.
- `vision`: `npm run validar` aprovado no pacote e nos dez frontends. No frontend o
  padrão `APLICOM_V1` foi conferido com 17 regras, 0 violações e 0 não verificáveis:
  o verificador leu as cores dos CSS importados e as classes resolvidas a partir do
  código-fonte de cada pacote (no frontend da WEBNETSHOP, 17 cores e 106 classes;
  no da APLICOM ENTREGAS, 17 cores e 103 classes). Lista vazia continua marcada
  como não verificável, nunca aprovada.
- O E2E do frontend sobe Core (55435) e RCAFácil (55436) reais e confirma login com MFA,
  RLS, proposta enviada pelo Core e revogação de capacidade após logout. O E2E do
  CLASSIXMAIL sobe Core (55439) e backend (55440) reais e confirma login com MFA,
  verificação de domínio, aprovação de template, campanha enviada via `email.send`,
  opt-out e execução registrada no Core. O E2E do CLASSIXPAY sobe Core (55443) e
  backend (55444) reais e confirma login com MFA, cobrança, bloqueio `403` de
  autorização, aviso via `email.send`, assinatura, reembolso, conciliação e disputa.
  O E2E do CONVENS sobe Core (55447) e backend (55448) reais e confirma login com
  MFA, contato com consentimento, anonimização LGPD, vínculo de oportunidade por
  metadado, conversa com eventos e tags, bloqueio `403` de WhatsApp e de cobrança,
  aviso via `email.send`, catálogo e pedido. O E2E do CLASSIXQUESTY sobe Core (55451)
  e backend (55452) reais e confirma login com MFA, formulário versionado, convite
  por `email.send`, bloqueio `403` de `survey.create` e `notification.push`,
  submissão única, relatório com mínimo amostral, anonimato sem exposição de
  participante ou IP e LGPD. O E2E do CLASSIXPRESTO sobe Core (55455) e backend
  (55456) reais e confirma login com MFA, política e alçada, aprovação e rejeição
  com aviso por `email.send`, bloqueio `403` de documento fiscal e reembolso,
  adiantamento com baixa, fechamento e reabertura justificada e lote contábil.

### Ressalva operacional resolvida

A criação de roles e a concessão de `BYPASSRLS` foram extraídas para `npm run db:bootstrap`,
executado com `DATABASE_BOOTSTRAP_URL` (superusuário). `db:migrate` agora rota normalmente com
`DATABASE_ADMIN_URL` = `aplicom_operator`, e `0001` falha com mensagem explícita se o bootstrap
não tiver sido executado.
