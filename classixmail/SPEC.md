# APLICOM CLASSIXMAIL — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM CLASSIXMAIL |
| Família / categoria | Serviços CLASSIX |
| Finalidade | Gestão de e-mails |
| Código de aplicativo | `APLICOM_CLASSIXMAIL` |
| Repositório | `classixmail/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

## 2. Fronteira de responsabilidade

**Fica no backend do CLASSIXMAIL (D6):** caixas, domínios, templates, campanhas,
destinatários, agendamento e preferências. Caixa de entrada e métricas de
abertura/clique dependem de capacidades a homologar e não têm endpoint nesta fatia.

**Fica no APLICOM Core:** envio efetivo, segredo do provedor de e-mail, identidade, autorização de capacidade, idempotência, auditoria, medição e ingestão de eventos via webhook homologado.

**Fica no APLICOM Vision:** exclusivamente layout da caixa de entrada, editor e painel de campanhas. O CLASSIXMAIL **consome** componentes visuais; não importa regra de negócio dele.

**Proibido:** o CLASSIXMAIL não guarda senha ou token SMTP/API, não chama o provedor diretamente e não reimplementa envio que já existe no Core.

## 3. Requisitos funcionais

- **RF-MAI-001 — Caixas.** Criar caixas por tenant com cota individual, filtros e regras de organização.
- **RF-MAI-002 — Domínios.** Cadastrar domínios de remetente com verificação de propriedade antes de liberar envio.
- **RF-MAI-003 — Templates.** Manter modelos versionados com aprovação interna e variáveis permitidas.
- **RF-MAI-004 — Campanhas.** Agendar disparo em lotes, com limite por janela e pausa automática em caso de falha do Core.
- **RF-MAI-005 — Envio.** Solicitar `email.send` ao Core com chave de idempotência; o app registra apenas `execution_id` e `trace_id`.
- **RF-MAI-006 — Caixa de entrada (a homologar).** Sincronizar mensagens recebidas somente por capacidade homologada, sem acesso direto ao provedor.
- **RF-MAI-007 — Métricas (a homologar).** Registrar abertura e clique a partir de eventos recebidos pelo Core, deduplicando por identificador externo.
- **RF-MAI-008 — Preferências.** Respeitar opt-out e critérios de LGPD antes de qualquer disparo.

## 4. Critérios de aceitação

- **CA-MAI-001** — Mensagem, contato e campanha de um tenant nunca aparecem para outro.
- **CA-MAI-002** — Repetir a chave de idempotência não duplica o envio.
- **CA-MAI-003** — Domínio sem verificação não pode enviar mensagem em nome do tenant.
- **CA-MAI-004** — Nenhuma credencial de SMTP ou API de e-mail existe no repositório ou no navegador.
- **CA-MAI-005** — Quando `email.event_ingest` for homologado, evento de abertura duplicado será descartado; a métrica final refletirá um único evento. Requisito pendente, não implementado nesta fatia.
- **CA-MAI-006** — Destinatário com opt-out ativo é excluído do lote antes da chamada ao Core.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `email.send` | Disparo de mensagens e campanhas | Demo determinística do Core (echo), não é envio real |
| `email.inbox_sync` | Sincronização de mensagens recebidas | A homologar com documentação oficial |
| `email.event_ingest` | Ingestão de abertura, clique e bounce | A homologar com documentação oficial |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).

## 6. Estado

Fatia vertical implementada em `backend/` e `frontend/`. O backend próprio guarda
caixas, domínios com verificação interna, templates versionados e aprovados,
campanhas, destinatários com opt-out e o registro de envios com `execution_id` e
`trace_id` devolvidos pelo Core. Somente `email.send` é executado: a verificação
de domínio é aprovação interna do tenant, sem consulta a DNS ou provedor. As
capacidades `email.inbox_sync` e `email.event_ingest` permanecem **a homologar**
e não possuem endpoint que simule evento real (D17).

O frontend faz login e MFA pelo Core, consome somente componentes do APLICOM
Vision e não contém credencial de provedor. Banco próprio `aplicom_classixmail`,
role `classixmail_app` sem `BYPASSRLS` e RLS fail-closed por tenant.
