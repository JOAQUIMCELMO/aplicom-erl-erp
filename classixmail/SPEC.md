# APLICOM CLASSIXMAIL — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM CLASSIXMAIL |
| Família / categoria | Serviços CLASSIX |
| Finalidade | Arquivar, organizar e classificar e-mails de várias contas |
| Código de aplicativo | `APLICOM_CLASSIXMAIL` |
| Repositório | `classixmail/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

## 2. Fronteira de responsabilidade

O CLASSIXMAIL **não envia e não recebe e-mail**. Ele não tem caixa de entrada,
redação, resposta, encaminhamento, campanha nem disparo. Também não fala IMAP,
POP3, SMTP ou API de fornecedor diretamente.

A função do aplicativo é:

1. conectar-se a várias contas de e-mail do tenant;
2. obter uma **cópia fiel da mensagem original** (`.eml`) por capacidade
   homologada do Core;
3. armazenar a cópia, os anexos e os metadados de origem;
4. classificar cada mensagem por **fábrica, pessoa ou `Diversos`**;
5. aplicar uma **etiqueta curta, social e editável** para filtragem.

**Fica no backend do CLASSIXMAIL (D6):** contas conectadas, referência de
segredo, cópia fiel, anexos, etiquetas, classificações, regras e consultas.
**Fica no APLICOM Core:** leitura efetiva do provedor, credencial, identidade,
autorização de capacidade, idempotência, auditoria e medição.
**Fica no APLICOM Vision:** somente layout e componentes visuais.

O CLASSIXMAIL guarda apenas `secret_ref`. A credencial real da conta permanece
exclusivamente no `secret-provider.ts` do Core. Nenhuma senha, token de provedor
ou URL privada de fornecedor entra no banco, no navegador ou no repositório.

> **Legado removido:** a fatia anterior de caixas, domínios, templates,
> campanhas e `email.send` saiu na Etapa C. A migração
> `0004_corte_legado.sql` aborta se ainda houver dados nas tabelas antigas e as
> remove sem `CASCADE`, preservando `fn_classixmail_immutable()` e as tabelas do
> arquivador. O teste `corte.test.ts` impede a reintrodução.

## 3. Conceitos e dados

Todas as tabelas de tenant usam `tenant_id uuid`, RLS `ENABLE` + `FORCE`,
política `p_tenant` e `GRANT` à role `classixmail_app`.

| Conceito | Conteúdo |
|---|---|
| `email_accounts` | `provider` (`gmail`, `yahoo`, `outlook`, `imap`, …), `provider_display_name` (nome social da origem), `external_account_ref`, `secret_ref`, status, cursor e última sincronização |
| `archived_messages` | `.eml` original em `bytea`, `raw_sha256`, cabeçalhos, assunto, remetente, destinatários, datas, corpo texto/HTML e contagem de anexos |
| `attachments` | nome, tipo, tamanho, `sha256` e conteúdo do anexo |
| `classifications` | `tipo` (`fabrica`, `pessoa`, `diversos`), `nome_curto`, `nome_exibicao`, regras e `ativo` |
| `message_annotations` | etiqueta aplicada à mensagem, vínculo opcional com a classificação e marca de ajuste manual |

A cópia fiel é **imutável**: `archived_messages` e `attachments` bloqueiam
`UPDATE` e `DELETE` por trigger. A etiqueta e a classificação vivem em
`message_annotations`, que é mutável por desenho, sem tocar no original.

O par `(tenant_id, account_id, external_message_id)` é único. Repetir a mesma
mensagem devolve a cópia existente e não duplica anexos nem etiqueta.

## 4. Etiquetas e classificação

### 4.1. Padrão da etiqueta

- Uma única etiqueta curta por mensagem, com 2 a 24 caracteres.
- Aceita letras (com acento), números, espaço, hífen e sublinhado.
- O texto é **social e editável**: a pessoa pode renomear uma classificação ou
  ajustar a etiqueta de uma mensagem sem alterar o `.eml`.
- `Diversos` é a etiqueta reservada de fallback, criada automaticamente por
  tenant e protegida contra renomeação ou mudança de tipo.
- A origem social (`Yahoo`, `Gmail`, `Outlook`, …) e o tipo
  (`fabrica`/`pessoa`) são metadados separados; **não** entram no texto da
  etiqueta.

### 4.2. Regras determinísticas

Cada classificação pode declarar, no máximo, 100 termos por lista:

- `remetentes`: endereços completos;
- `dominios`: domínios do remetente;
- `assuntos`: trechos do assunto;
- `palavras`: trechos do assunto ou do corpo texto.

A primeira classificação ativa que casar vence, na ordem de criação. Se nenhuma
casar, a mensagem recebe `Diversos`. A pessoa pode reclassificar depois; um
ajuste manual nunca é sobrescrito por renomeação automática da classe.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `email.inbox_sync` | Leitura de conta para gerar a cópia fiel | A homologar com documentação oficial |
| `email.event_ingest` | Eventos externos de arquivamento, se necessário | A homologar; sem uso nesta fatia |

`POST /email-accounts/:id/sync` responde **`403 CAPABILITY_NOT_PUBLISHED`** em
`onRequest`, antes de autenticação, corpo, Core ou banco. O bloqueio é
fail-closed e intencional até a homologação ERL. Não existe rota que simule
mensagem recebida, provedor ou evento externo.

O CLASSIXMAIL **não consome `email.send`**. Envio e recebimento para o usuário
estão fora do produto.

## 6. Requisitos funcionais

- **RF-ARQ-001 — Contas.** Cadastrar e listar contas por tenant, com provedor,
  nome social da origem, referência externa e `secret_ref`; sem credencial local.
- **RF-ARQ-002 — Cópia fiel.** Arquivar o `.eml` original com hash SHA-256,
  cabeçalhos, metadados e anexos; original imutável.
- **RF-ARQ-003 — Classificação.** Criar, listar e editar classificações de
  fábrica ou pessoa, com regras determinísticas e fallback `Diversos`.
- **RF-ARQ-004 — Etiqueta editável.** Aplicar etiqueta automática e permitir
  ajuste manual curto, sem tocar no original.
- **RF-ARQ-005 — Consulta.** Filtrar mensagens por conta, origem, etiqueta,
  período e texto; abrir metadados, `.eml` e anexos.
- **RF-ARQ-006 — Sincronização fail-closed.** Expor a rota de sincronização
  somente com `403` enquanto `email.inbox_sync` não for homologada.
- **RF-ARQ-007 — Isolamento.** Nenhuma conta, mensagem, etiqueta ou anexo de um
  tenant aparece para outro.
- **RF-ARQ-008 — Sem envio/recebimento.** Nenhuma rota, tela ou capacidade do
  arquivador envia, recebe para o usuário, responde ou encaminha mensagem.

## 7. Critérios de aceitação

- **CA-ARQ-001** — Repetir `external_message_id` na mesma conta não duplica a
  mensagem nem os anexos.
- **CA-ARQ-002** — A rota de sincronização devolve `403 CAPABILITY_NOT_PUBLISHED`
  antes de autenticação e de corpo, sem chamar o Core e sem gravar `executions`.
- **CA-ARQ-003** — O `.eml` recuperado é byte a byte igual ao arquivado e tem
  `Content-Type: message/rfc822`.
- **CA-ARQ-004** — Etiqueta manual altera apenas `message_annotations`; o hash e
  o conteúdo do `.eml` permanecem iguais.
- **CA-ARQ-005** — Mensagem sem regra recebe `Diversos`; a etiqueta reservada não
  pode ser renomeada.
- **CA-ARQ-006** — Token de outro tenant recebe `404` ao buscar mensagem, `.eml`,
  anexo ou etiqueta da primeira empresa.
- **CA-ARQ-007** — Nenhuma credencial de provedor existe no banco, no navegador
  ou no repositório; apenas `secret_ref`.

## 8. Estado da implementação

Fase 1 concluída no backend: migração `0003_arquivador.sql`, modelos Drizzle,
regras de classificação/etiqueta, rotas de contas, classificações, mensagens,
`.eml`, anexos e ajuste manual, além do gate `onRequest` para
`email.inbox_sync`. A suíte E2E cobre o bloqueio, a cópia fiel, deduplicação,
edição de etiqueta, propagação de renomeação e isolamento entre tenants.

Etapas A, B e C concluídas: retenção provada antes do corte, frontend do
arquivador e remoção física do legado de campanhas. A homologação ERL de
`email.inbox_sync` é a etapa seguinte. Enquanto a capacidade não for homologada,
nenhuma conta é lida e nenhuma mensagem real é arquivada.
