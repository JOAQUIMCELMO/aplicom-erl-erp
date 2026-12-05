# Manifesto de retenção — APLICOM CLASSIXMAIL

**Status:** corte da Etapa C aplicado; base do arquivador preservada.
**Baseline de código:** `544d621` (`CLASSIXMAIL: arquivador multi-conta com copia fiel e etiqueta editavel`).
**Tag local de rollback:** `classixmail-pre-corte-544d621`.
**Escopo:** backend, frontend, migrações, testes e vínculos do CLASSIXMAIL no ecossistema.

## 1. Regra do corte

Só pode sair o que pertence ao contrato de **campanha e envio**. Fica tudo o que é
base do arquivador: contas, cópia fiel, anexos, etiquetas, classificações,
anotação, RLS, autenticação, capacidade de sincronização, preferências visuais e
primitivas de UI compartilhadas.

A remoção será feita em etapa separada, depois da UI nova. Este manifesto e o
teste `classixmail/backend/tests/unit/retencao.test.ts` são a prova executável de
que a lista branca não desapareceu.

## 2. Lista branca congelada

### 2.1 Backend — produto e runtime

| Item | Por que fica |
|---|---|
| `src/domain/arquivador.ts` | Contas, classificações, ingestão idempotente, busca, `.eml`, anexos e anotação. |
| `src/domain/preferenciasVisuais.ts` | Padrão COLOR STUDIO compartilhado; não é campanha. |
| `src/db/schema.ts` — `emailAccounts`, `classifications`, `archivedMessages`, `attachments`, `messageAnnotations`, `visualPreferences` | Modelo de dados do arquivador e da preferência visual. |
| `src/db/client.ts` | Pool e transação de tenant com `app.current_tenant`. |
| `src/auth/token.ts` | Validação de token de usuário no Core. |
| `src/server/app.ts` | Composição do servidor. |
| `src/server/middleware.ts` | Validação de token e propagação do erro de capacidade. |
| `src/server/types.ts` | Contratos de request/tenant autenticado. |
| `src/server/routes.ts` | Rotas de health, contas, classificações, mensagens, `.eml`, anexos, anotação e preferência visual. |
| `src/config.ts` | Configuração de banco, Core e credencial de máquina. |
| `src/errors.ts` | Erros de fronteira e indisponibilidade de conector. |
| `src/main.ts` | Inicialização do processo. |
| `scripts/bootstrap.ts`, `scripts/migrate.ts` | Criação de role e aplicação de migrações. |
| `tests/e2e/arquivador.test.ts` | Prova dos 6 comportamentos do arquivador. |

### 2.2 Backend — migrações e funções

| Item | Por que fica |
|---|---|
| `drizzle/0000_init.sql` | Histórico aplicado e criação de `fn_classixmail_immutable()`. |
| `drizzle/0001_preferencias_visuais.sql` | Histórico aplicado da preferência visual. |
| `drizzle/0002_email_outbox.sql` | Histórico aplicado; a tabela legada só sai na `0004`. |
| `drizzle/0003_arquivador.sql` | Cria as cinco tabelas do arquivador e usa `fn_classixmail_immutable()`. |
| `fn_classixmail_immutable()` | Trigger de imutabilidade de `archived_messages` e `attachments`. |

### 2.3 Frontend — fronteira, autenticação e primitivas

| Item | Por que fica |
|---|---|
| `src/api/http.ts` | Cliente HTTP, token, trace e erros. |
| `src/auth/core-auth.ts`, `src/auth/session.ts` | Login, MFA, logout e sessão. |
| `src/config.ts`, `src/main.ts`, `index.html`, `vite.config.ts` | Bootstrap público e configuração visual. |
| `src/ui/render.ts` | Primitivas de campo, botão, badge, aviso, cartão, login, MFA, seletor visual e shell. |
| `src/ui/app.ts` | Login, MFA, logout, visual, navegação, foco e tratamento de erro. |
| `src/ui/format.ts` | `formatarData`, mantido como utilitário de apresentação. |
| `src/types.ts` | `Saude`, `PreferenciaVisual` e tipos do arquivador. |
| `tests/unit/auth.test.ts`, `http.test.ts`, `fronteira.test.ts`, `padrao.test.ts`, `tests/setup.ts` | Cobertura de autenticação, fronteira e padrão visual. |
| `tests/unit/app.test.ts`, `client.test.ts`, `format.test.ts`, `render.test.ts`, `tests/e2e/fluxo-real.test.ts` | Serão reescritos, não simplesmente apagados; a UI nova precisa de cobertura equivalente. |

### 2.4 Ecossistema

| Item | Por que fica |
|---|---|
| `email.send` no catálogo universal | Usado por outros aplicativos; o CLASSIXMAIL deixa de consumir, não remove do ecossistema. |
| `email.inbox_sync` | Capacidade central do arquivador, implementada no Core; publicação ERL pendente. |
| Registro, vínculo e credencial de máquina do CLASSIXMAIL no seed do Core | A credencial executa `email.inbox_sync` por `/api/v1/services/execute`. |
| Helpers de outbox de `@aplicom/base` | Compartilhados por outros aplicativos; só a cópia local do CLASSIXMAIL sai. |

## 3. Remoção executada na Etapa C

A remoção ocorreu depois da UI nova e dos testes novos verdes.

| Item | Prova de que não é base futura |
|---|---|
| `src/domain/campaigns.ts` | Só existe para envio, `sends`, `email_outbox` e `email.send`. |
| `src/domain/domains.ts` | Verificação de domínio para envio; a classificação usa JSON em `classifications.regras`. |
| `src/domain/mailboxes.ts` | Caixa de envio substituída por `email_accounts`. |
| `src/domain/templates.ts` | O arquivador guarda o `.eml` original e não redige template. |
| `src/outbox/email.ts` | Outbox local exclusivo de `email.send`. |
| Partes de envio de `src/core/client.ts` | Removidos `enviarEmail` e o contrato de envio; token/cache de máquina preservados. |
| 16 rotas legadas de `src/server/routes.ts` | Caixas, domínios, templates, campanhas, destinatários e envio. |
| Tabelas `mailboxes`, `domains`, `templates`, `campaigns`, `recipients`, `sends`, `email_outbox` em `src/db/schema.ts` | Todas pertencem ao contrato de campanha/envio. |
| `tests/e2e/classixmail.test.ts` | 9 testes de campanha; health e isolamento entre tenants migrados para `arquivador.test.ts`. |
| Telas, handlers e testes de campanha do frontend | Substituídos pela UI do arquivador. |
| Permissão, `appCapability` e quota de `email.send` do CLASSIXMAIL no seed do Core | O app não envia mais; manter app, vínculo e credencial. |

## 4. Lista cinza — decisão separada

| Item | Motivo |
|---|---|
| `email.event_ingest` | Sem consumidor no repositório, mas previsto na SPEC como opcional. Não remover sem decisão de escopo. |
| `classixmailClientId` no retorno do seed | Pode ser usado pelo teste futuro de sync. |
| `email_outbox` de outros aplicativos | Cada aplicativo tem sua própria cópia; só a do CLASSIXMAIL foi dropada. |

## 5. Guardas de engenharia

1. **Tag local:** `classixmail-pre-corte-544d621`.
2. **Teste de retenção:** falha se um arquivo, export, rota, gate, migração ou vínculo da lista branca desaparecer.
3. **Migração `0004` com aborto por dados:** antes de qualquer `DROP TABLE`, verifica se há registros legados e aborta com mensagem clara. Sem `CASCADE`.
4. **Prova negativa:** busca executável em `tests/unit/corte.test.ts` por `email.send`, `campaigns`, `email_outbox`, `mailboxes` e `recipients` dentro do código do CLASSIXMAIL; só restam referências históricas/documentais.
5. **Prova positiva:** `fn_classixmail_immutable`, as cinco tabelas do arquivador, `visual_preferences` e os dois triggers de imutabilidade seguem no banco de teste.
6. **Rollback:** tag local e `git reset --hard`; banco só depois de dump/backup.

## 6. Baseline registrado

| Suíte | Antes da guarda | Com a guarda | Depois do corte |
|---|---:|---:|---:|
| `classixmail/backend` | 15/15 | 56/56 | 57/57 |
| `classixmail/frontend` | 40/40 | 40/40 | 43/43 |
| `aplicom` | 26/26 | 26/26 | 26/26 |
| `aplicom-core` | 84/84 | 84/84 | 84/84 |

Build do backend e `typecheck`/`build` do frontend aprovados. O Core exige o cluster de teste na porta `55432`; sem `DATABASE_URL`/`DATABASE_ADMIN_URL` ele tenta `5432` e falha por ambiente, não por código.

A Etapa D (acervo multi-conta) elevou o backend para **58/58** e o frontend para
**44/44** unitários + **1/1** E2E, sem afrouxar as guardas de retenção. Nessa
etapa o gate local `src/core/capacidades.ts` foi removido: a autorização de
`email.inbox_sync` passou a ser exclusivamente do Core/PDP, e o teste de retenção
mantém a proibição de o middleware voltar a chamar `exigirHomologacao`.

## 7. Fechamento da Etapa C

- `0004_corte_legado.sql` aplicada no banco de teste: 7 tabelas legadas removidas
  sem `CASCADE`, com contagem zero antes do `DROP`.
- Prova positiva no banco: `fn_classixmail_immutable()` presente; tabelas
  `email_accounts`, `classifications`, `archived_messages`, `attachments`,
  `message_annotations` e `visual_preferences` presentes; triggers
  `trg_archived_messages_immutable` e `trg_attachments_immutable` ativos.
- Prova negativa no código: `email.send`, `enviarEmail`, tabelas e rotas de
  campanha não existem no CLASSIXMAIL; o teste `tests/unit/corte.test.ts` falha
  se voltarem. A única chamada a `/api/v1/services/execute` é a de
  `email.inbox_sync`, e o teste exige o provisionamento do segredo no Core.
- Ecossistema: o Core mantém `email.send` no catálogo universal, mas não concede
  mais permissão, `appCapability` nem cota ao CLASSIXMAIL; app, vínculo e
  credencial de máquina continuam para o sync de leitura.
- Motor: o perfil do CLASSIXMAIL descreve arquivamento e não há mais arestas de
  outros aplicativos para ele via Core.
