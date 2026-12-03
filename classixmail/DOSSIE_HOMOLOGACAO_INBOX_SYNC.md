# Dossiê de homologação ERL — `email.inbox_sync`

**Para:** Admin ERL  
**Assunto:** Solicitação de homologação — `email.inbox_sync` (CLASSIXMAIL)  
**Referência:** UM-008 (D8) — Promoção pela E R L

Prezados,

Solicito a homologação da capacidade `email.inbox_sync` no catálogo executável
do Core. O CLASSIXMAIL usa essa capacidade exclusivamente para ler contas
conectadas e gerar uma cópia fiel da mensagem original para arquivamento. O
aplicativo **não envia, não recebe para o usuário, não responde e não
encaminha**.

## 1. Capacidade pretendida

- **Código:** `email.inbox_sync`
- **Uso:** leitura incremental de uma conta de e-mail do tenant para arquivar o
  `.eml` original, cabeçalhos, metadados e anexos.
- **Estado atual:** `a_homologar`. A rota
  `POST /api/v1/classixmail/email-accounts/:id/sync` responde
  `403 CAPABILITY_NOT_PUBLISHED` em `onRequest`, antes de autenticação, corpo,
  chamada ao Core ou gravação. Nenhuma conta real é lida nesta fatia.
- **Fronteira:** o Core continua sendo o único executor, o guardião do segredo e
  a fonte de custo. O CLASSIXMAIL guarda apenas `secret_ref`, nunca a credencial.
- **Fora de escopo:** `email.send`, caixa de entrada do usuário, SMTP, envio,
  resposta, encaminhamento e campanhas. Esses itens não fazem parte do produto.

## 2. Dados e conformidade

- `email_accounts`: `provider`, `provider_display_name` (nome social da origem),
  `external_account_ref`, `secret_ref`, status e cursor de sincronização.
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
- Nenhuma chave, senha ou URL privada de fornecedor no repositório, no banco ou
  no navegador. Segredo e criptografia somente no `secret-provider.ts` do Core.
- Custo ausente permanece `null`; nenhum valor é estimado localmente.

## 3. Validação atual

- Backend CLASSIXMAIL: **57/57** (E2E do arquivador + guardas de retenção e de corte).
- Bloqueio coberto com e sem token: a resposta é `403` antes de auth e corpo.
- Cópia fiel coberta por comparação byte a byte e `Content-Type: message/rfc822`.
- Deduplicação por `(tenant_id, account_id, external_message_id)`.
- Ajuste manual de etiqueta não altera o hash nem o conteúdo do `.eml`.
- Isolamento entre tenants coberto em mensagem, `.eml` e anexos.

## 4. Pedido

Promover `email.inbox_sync` no catálogo executável do Core, com versão de
conector homologada pela Admin ERL, escopo mínimo de leitura, cursor incremental
e segredo guardado apenas no Core. Manter o contrato OpenAPI inalterado e o
comportamento fail-closed até a publicação.

A liberação no CLASSIXMAIL depende também da atualização autorizada do catálogo
universal (`aplicom/src/motor/capacidades.ts`) e da substituição do gate local
`exigirHomologacao()`, conforme
[`../aidia/HOMOLOGACAO_RUNBOOK.md`](../aidia/HOMOLOGACAO_RUNBOOK.md).

Atenciosamente,  
Time APLICOM CLASSIXMAIL
