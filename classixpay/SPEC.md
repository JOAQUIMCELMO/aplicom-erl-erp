# APLICOM CLASSIXPAY — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM CLASSIXPAY |
| Família / categoria | Serviços CLASSIX |
| Finalidade | Organização de pagamentos |
| Código de aplicativo | `APLICOM_CLASSIXPAY` |
| Repositório | `classixpay/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

## 2. Fronteira de responsabilidade

**Fica no backend do CLASSIXPAY (D6):** cobranças, assinaturas, conciliação interna,
regras de reembolso, disputas e avisos. Cobrança, estorno e webhook dependem de
capacidades a homologar: o backend prepara os dados e recusa a autorização sem
chamar o Core (fail-closed).

**Fica no APLICOM Core:** autorização de capacidade, idempotência, auditoria,
medição, quota e o único envio executável nesta fatia (`email.send`). Tokenização,
segredo do gateway, cobrança, estorno e webhook só entram no catálogo executável
com documentação oficial e autorização ERL (D17).

**Fica no APLICOM Vision:** exclusivamente layout de checkout, histórico e painel de conciliação.

**Proibido:** armazenar PAN, CVV, token de gateway ou segredo; chamar gateway diretamente; confiar em retorno do navegador como confirmação de pagamento.

## 3. Requisitos funcionais

- **RF-PAY-001 — Cobrança (preparação).** Criar cobrança com valor, moeda, vencimento e pedido relacionado. A autorização por `payment.charge` fica bloqueada até homologação.
- **RF-PAY-002 — Idempotência.** Toda cobrança usa chave de idempotência derivada do pedido, impedindo duplicidade.
- **RF-PAY-003 — Assinatura.** Manter recorrência com ciclo, renovação, pausa e cancelamento, registrando cada evento.
- **RF-PAY-004 — Webhook (a homologar).** Receber confirmação somente pelo Core, validando assinatura e deduplicando por identificador externo. Sem endpoint nesta fatia.
- **RF-PAY-005 — Reembolso (preparação).** Registrar pedido com aprovação interna e valor limitado ao da cobrança. A autorização por `payment.refund` fica bloqueada até homologação.
- **RF-PAY-006 — Conciliação.** Comparar cobranças confirmadas com extrato recebido pelo Core, marcando divergências para revisão.
- **RF-PAY-007 — Disputa.** Registrar contestação com prazo, evidências e responsável.
- **RF-PAY-008 — Relatórios.** Emitir arrecadação, taxa de sucesso e perdas por período, sem expor dados sensíveis do meio de pagamento.

## 4. Critérios de aceitação

- **CA-PAY-001** — Nenhum dado de cartão completo é gravado no app, no log ou no navegador.
- **CA-PAY-002** — A mesma chave de idempotência nunca gera duas cobranças.
- **CA-PAY-003** — Nenhuma cobrança é considerada confirmada: não há capacidade de webhook homologada nem evento simulado.
- **CA-PAY-004** — Reembolso acima do valor da cobrança é recusado antes de qualquer chamada ao Core.
- **CA-PAY-005** — Quando `payment.webhook_ingest` for homologado, evento duplicado não alterará saldo nem status. Requisito pendente, não implementado nesta fatia.
- **CA-PAY-006** — Nenhum erro bruto de fornecedor é exposto; as capacidades de pagamento não são chamadas.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `payment.charge` | Autorização e captura de cobrança | A homologar com documentação oficial (catalogada na base) |
| `payment.refund` | Reembolso total ou parcial | A homologar com documentação oficial (catalogada na base) |
| `payment.webhook_ingest` | Confirmação e conciliação de eventos | A homologar com documentação oficial (não catalogada na base; bloqueio local fail-closed) |
| `email.send` | Recibo e aviso de cobrança | Demo determinística do Core (echo), não é envio real |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).

## 6. Estado

Fatia vertical implementada em `backend/` e `frontend`, com banco próprio
`aplicom_classixpay`, role `classixpay_app` sem `BYPASSRLS` e RLS fail-closed por
tenant. O backend registra cobranças `pending_homologacao`, assinaturas e seus
eventos, reembolsos preparados, extratos, revisões de conciliação e disputas.
`capacidadeExecutavel()`/gate local bloqueiam `payment.charge`, `payment.refund` e
`payment.webhook_ingest`: a autorização devolve `403 CAPABILITY_NOT_PUBLISHED`
sem chamar o Core, sem gravar `executions` e sem confirmar pagamento. `payment.charge`
e `payment.refund` estão catalogadas como `a_homologar` na base; `payment.webhook_ingest`
não está catalogada na base (fail-closed por ausência e por gate local). Não há rota
de webhook, dado de cartão ou segredo de gateway. Somente `email.send` é executado
para avisos de cobrança pendente, com `execution_id` e `trace_id` gravados.

O frontend faz login e MFA pelo Core, usa somente o APLICOM Vision e exibe aviso
explícito de que cobrança e estorno não estão homologados.
