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

O CLASSIXMAIL **não envia e não recebe e-mail para o usuário**. Ele não tem caixa
de entrada própria, redação, resposta, encaminhamento, campanha nem disparo.
Também não fala IMAP, POP3, SMTP ou API de fornecedor diretamente: quem lê a
caixa em modo somente leitura é o conector `imap_readonly` do APLICOM Core.

A função do aplicativo é:

1. conectar-se a várias contas IMAP do tenant, cada uma com dono e leitores
   autorizados;
2. obter uma **cópia fiel da mensagem original** (`.eml`) por capacidade
   homologada do Core;
3. armazenar a cópia, os anexos e os metadados de origem;
4. classificar cada mensagem por **fábrica, pessoa ou `Diversos`**;
5. aplicar uma **etiqueta curta, social e editável** para filtragem.

**Fica no backend do CLASSIXMAIL (D6):** contas, dono, leitores autorizados,
cópia fiel, anexos, etiquetas, classificações, regras e consultas.
**Fica no APLICOM Core:** leitura efetiva do provedor, credencial, identidade,
autorização de capacidade, idempotência, auditoria e medição.
**Fica no APLICOM Vision:** somente layout e componentes visuais.

O acervo pertence à empresa. Cada conta tem um **dono** (`owner_user_id`), que é
o único autorizado a sincronizar/copiar, e pode ter **leitores autorizados** em
`email_account_viewers`, que apenas consultam e classificam. A credencial real
da conta permanece exclusivamente no `secret-provider.ts` do Core; o
CLASSIXMAIL guarda apenas o envelope cifrado devolvido pelo Core
(`v2:<tenant>:…`), nunca a senha em claro, e não expõe esse envelope na API.
Nenhuma senha, token de provedor ou URL privada de fornecedor entra no banco, no
navegador ou no repositório.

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
| `email_accounts` | `owner_user_id`, `provider` (`imap`, …), `provider_display_name`, `external_account_ref`, envelope cifrado em `secret_ref`, configuração IMAP (`imap_host`, `imap_port`, `imap_secure`, `imap_username`, `mailbox`), status, cursor e última sincronização |
| `email_account_viewers` | `user_id` autorizado pelo dono a ler e classificar a conta, com `granted_by` e data |
| `archived_messages` | `.eml` original em `bytea`, `raw_sha256`, cabeçalhos, assunto, remetente, destinatários, datas, corpo texto/HTML e contagem de anexos |
| `attachments` | nome, tipo, tamanho, `sha256` e conteúdo do anexo |
| `classifications` | `tipo` (`fabrica`, `pessoa`, `diversos`), `nome_curto`, `nome_exibicao`, regras e `ativo` |
| `message_annotations` | etiqueta aplicada à mensagem, vínculo opcional com a classificação e marca de ajuste manual |

A cópia fiel é **imutável**: `archived_messages` e `attachments` bloqueiam
`UPDATE` e `DELETE` por trigger. A etiqueta e a classificação vivem em
`message_annotations`, que é mutável por desenho, sem tocar no original.

O par `(tenant_id, account_id, external_message_id)` é único. Repetir a mesma
mensagem devolve a cópia existente e não duplica anexos nem etiqueta.

### 3.1 Dono e leitores

- O dono é gravado a partir do usuário do token no cadastro da conta. Só ele
  sincroniza e copia mensagens.
- O dono gerencia os leitores da conta; um leitor só enxerga a conta quando é
  dono ou está em `email_account_viewers`.
- Leitor autorizado lê mensagens, `.eml`, anexos e classifica; não cadastra
  conta, não sincroniza e não gerencia outros leitores.
- Conta legada sem `owner_user_id` permanece no banco, mas fica inacessível até
  receber dono por intervenção administrativa segura.
- Um usuário de outro tenant nunca é aceito como dono ou leitor, mesmo que o
  UUID exista.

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
| `email.inbox_sync` | Leitura incremental da conta pelo conector `imap_readonly` para gerar a cópia fiel | Implementada no Core; publicação ERL pendente |
| `email.event_ingest` | Eventos externos de arquivamento, se necessário | A homologar; sem uso nesta fatia |

O cadastro de conta envia a senha em claro somente por TLS ao Core
(`POST /api/v1/connectors/email-accounts/secret`), que a cifra e devolve o
envelope `v2:<tenant>:…`. O CLASSIXMAIL persiste só esse envelope e nunca o
devolve na API.

`POST /email-accounts/:id/sync` exige pessoa autenticada e **só o dono** pode
sincronizar. A propriedade é verificada antes de qualquer chamada externa. A
leitura é incremental por UID/UIDVALIDITY, com `BODY.PEEK[]` e TLS obrigatório
fora de loopback. Enquanto a capacidade não estiver publicada, o Core responde
`403 CAPABILITY_NOT_PUBLISHED` e nada é gravado; o CLASSIXMAIL não mantém gate
local nem simula mensagem recebida.

O CLASSIXMAIL **não consome `email.send`**. Envio e recebimento para o usuário
estão fora do produto.

## 6. Requisitos funcionais

- **RF-ARQ-001 — Contas.** Cadastrar e listar contas por tenant, com dono,
  configuração IMAP, provedor/nome social e envelope cifrado; sem credencial em
  claro no CLASSIXMAIL.
- **RF-ARQ-002 — Cópia fiel.** Arquivar o `.eml` original com hash SHA-256,
  cabeçalhos, metadados e anexos; original imutável.
- **RF-ARQ-003 — Classificação.** Criar, listar e editar classificações de
  fábrica ou pessoa, com regras determinísticas e fallback `Diversos`.
- **RF-ARQ-004 — Etiqueta editável.** Aplicar etiqueta automática e permitir
  ajuste manual curto, sem tocar no original.
- **RF-ARQ-005 — Consulta.** Filtrar mensagens por conta, origem, etiqueta,
  período e texto; abrir metadados, `.eml` e anexos.
- **RF-ARQ-006 — Sincronização fail-closed.** A rota de sincronização só copia
  quando o Core autoriza `email.inbox_sync`; sem publicação, a resposta é
  `403 CAPABILITY_NOT_PUBLISHED` e nada é gravado.
- **RF-ARQ-007 — Isolamento.** Nenhuma conta, mensagem, etiqueta ou anexo de um
  tenant aparece para outro.
- **RF-ARQ-008 — Sem envio/recebimento.** Nenhuma rota, tela ou capacidade do
  arquivador envia, recebe para o usuário, responde ou encaminha mensagem.
- **RF-ARQ-009 — Propriedade.** Somente o dono (`owner_user_id`) sincroniza e
  copia; leitor autorizado nunca dispara cópia.
- **RF-ARQ-010 — Leitores.** O dono gerencia `email_account_viewers`; leitores
  da mesma empresa apenas leem e classificam.

## 7. Critérios de aceitação

- **CA-ARQ-001** — Repetir `external_message_id` na mesma conta não duplica a
  mensagem nem os anexos.
- **CA-ARQ-002** — Sem `email.inbox_sync` publicado, a sincronização devolve
  `403 CAPABILITY_NOT_PUBLISHED` e nada é gravado. Com a capacidade autorizada,
  o dono sincroniza por cursor e a cópia é criada uma única vez.
- **CA-ARQ-003** — O `.eml` recuperado é byte a byte igual ao arquivado e tem
  `Content-Type: message/rfc822`.
- **CA-ARQ-004** — Etiqueta manual altera apenas `message_annotations`; o hash e
  o conteúdo do `.eml` permanecem iguais.
- **CA-ARQ-005** — Mensagem sem regra recebe `Diversos`; a etiqueta reservada não
  pode ser renomeada.
- **CA-ARQ-006** — Token de outro tenant recebe `404` ao buscar mensagem, `.eml`,
  anexo ou etiqueta da primeira empresa.
- **CA-ARQ-007** — Nenhuma credencial de provedor existe em claro no banco, no
  navegador ou no repositório; o CLASSIXMAIL guarda só o envelope cifrado
  `v2:<tenant>:…`, que nunca é devolvido pela API.
- **CA-ARQ-008** — Só o dono sincroniza; leitor autorizado recebe erro ao tentar
  sincronizar.
- **CA-ARQ-009** — Dono e leitores da mesma empresa veem a conta; usuário de
  outro tenant ou não autorizado não vê.
- **CA-ARQ-010** — Revogar um leitor remove o acesso imediatamente, sem apagar a
  cópia nem a classificação.

## 8. Estado da implementação

Fase 1 concluída no backend: migração `0003_arquivador.sql`, modelos Drizzle,
regras de classificação/etiqueta, rotas de contas, classificações, mensagens,
`.eml`, anexos e ajuste manual. A suíte E2E cobre a cópia fiel, deduplicação,
edição de etiqueta, propagação de renomeação e isolamento entre tenants.

Etapas A, B e C concluídas: retenção provada antes do corte, frontend do
arquivador e remoção física do legado de campanhas. A Etapa D entregou a migração
`0005_propriedade_e_imap.sql`, dono, leitores autorizados, configuração IMAP,
cursor/UIDVALIDITY, provisionamento cifrado no Core e sincronização real pelo
conector `imap_readonly`. A suíte cobre dono, leitor, revogação e a negação
`CAPABILITY_NOT_PUBLISHED` sem gravação.

A publicação ERL de `email.inbox_sync` é a etapa seguinte. Enquanto a capacidade
não for publicada, nenhuma conta real é lida e nenhuma mensagem real é arquivada.
