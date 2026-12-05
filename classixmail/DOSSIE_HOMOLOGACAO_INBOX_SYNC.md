# Dossiê de homologação ERL — `email.inbox_sync`

**Para:** Admin ERL  
**Assunto:** Solicitação de homologação — `email.inbox_sync` (CLASSIXMAIL)  
**Referência:** UM-008 (D8) — Promoção pela E R L

Prezados,

Solicito a homologação da capacidade `email.inbox_sync` no catálogo executável
do Core. O CLASSIXMAIL usa essa capacidade exclusivamente para ler contas IMAP
conectadas, em modo somente leitura, e gerar uma cópia fiel da mensagem original
para arquivamento. O aplicativo **não envia, não recebe para o usuário, não
responde e não encaminha**.

## 1. Capacidade pretendida

- **Código:** `email.inbox_sync`
- **Uso:** leitura incremental de uma conta IMAP do tenant para arquivar o
  `.eml` original, cabeçalhos, metadados e anexos.
- **Conector:** `imap_readonly` versão `1.0.0`, com `BODY.PEEK[]`, TLS
  obrigatório fora de loopback e cursor por UID/UIDVALIDITY.
- **Estado atual:** implementada no Core e no CLASSIXMAIL; publicação ERL
  pendente. Enquanto a capacidade não estiver publicada, o Core responde
  `403 CAPABILITY_NOT_PUBLISHED` e nenhuma mensagem é arquivada. O CLASSIXMAIL
  não mantém gate local: a decisão é do Core/PDP.
- **Provisionamento:** a senha IMAP vai em claro somente por TLS até
  `POST /api/v1/connectors/email-accounts/secret`, que a cifra no Core e devolve
  o envelope `v2:<tenant>:…`. O CLASSIXMAIL persiste só esse envelope e nunca o
  expõe na API.
- **Propriedade:** cada conta tem um dono (`owner_user_id`). Somente o dono
  sincroniza/copia e gerencia leitores; leitores autorizados da mesma empresa
  apenas leem e classificam.
- **Fronteira:** o Core continua sendo o único executor, o guardião do segredo e
  a fonte de custo. O CLASSIXMAIL não acessa provedor nem o banco do Core.
- **Fora de escopo:** `email.send`, caixa de entrada do usuário, SMTP, envio,
  resposta, encaminhamento e campanhas. Esses itens não fazem parte do produto.

## 2. Dados e conformidade

- `email_accounts`: dono, `provider`, `provider_display_name` (nome social da
  origem), `external_account_ref`, envelope cifrado em `secret_ref`,
  configuração IMAP (`imap_host`, `imap_port`, `imap_secure`, `imap_username`,
  `mailbox`), status e cursor de sincronização.
- `email_account_viewers`: usuários autorizados pelo dono a ler e classificar a
  mesma conta, com `granted_by` e data.
- `archived_messages`: `.eml` em `bytea`, `raw_sha256`, cabeçalhos, assunto,
  remetente, destinatários, datas, corpo texto/HTML e contagem de anexos.
- `attachments`: nome, tipo, tamanho, `sha256` e conteúdo.
- `classifications`: `fabrica`, `pessoa` ou fallback reservado `Diversos`.
- `message_annotations`: etiqueta curta, social e editável, com vínculo opcional
  à classificação e marca de ajuste manual.
- Cópia fiel e anexos são imutáveis por trigger; etiqueta e classificação ficam
  separadas para permitir ajuste sem reescrever o original.
- RLS `ENABLE` + `FORCE`, policy `p_tenant` e `GRANT` à role `classixmail_app`.
  O tenant vem exclusivamente do token validado.
- Nenhuma senha, chave ou URL privada de fornecedor em claro no repositório, no
  banco ou no navegador. Segredo e criptografia somente no `secret-provider.ts`
  do Core.
- Custo ausente permanece `null`; nenhum valor é estimado localmente.

## 3. Validação atual

- Backend CLASSIXMAIL: **57/57** na suíte completa.
- E2E do arquivador: **8/8**, cobrindo dono, leitor autorizado, revogação,
  tentativa de leitura por terceiro e negação `CAPABILITY_NOT_PUBLISHED` sem
  gravação.
- Core: conector `imap_readonly` com testes unitário e E2E; `tsc --noEmit` OK.
- Frontend CLASSIXMAIL: **44/44** unitários e **1/1** E2E.
- Cópia fiel coberta por comparação byte a byte e `Content-Type: message/rfc822`.
- Deduplicação por `(tenant_id, account_id, external_message_id)`.
- Ajuste manual de etiqueta não altera o hash nem o conteúdo do `.eml`.
- Isolamento entre tenants coberto em mensagem, `.eml` e anexos.
- Cursor e UIDVALIDITY cobertos; leitura usa `BODY.PEEK[]` e TLS obrigatório
  fora de loopback.

## 4. Pedido

Promover `email.inbox_sync` no catálogo executável do Core, com o conector
`imap_readonly` versão `1.0.0` homologada pela Admin ERL, escopo mínimo de
leitura, cursor incremental e segredo guardado apenas no Core. Manter o contrato
OpenAPI inalterado e o comportamento fail-closed até a publicação.

A liberação no CLASSIXMAIL não depende de alteração no catálogo universal nem de
gate local: o aplicativo só executa a capacidade pela rota
`/api/v1/services/execute`, com token de máquina, e obedece à decisão do
Core/PDP.

Atenciosamente,  
Time APLICOM CLASSIXMAIL
