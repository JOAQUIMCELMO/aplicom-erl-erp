# APLICOM CLASSIXPRESTO — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM CLASSIXPRESTO |
| Família / categoria | Serviços CLASSIX |
| Finalidade | Gestão de despesas |
| Código de aplicativo | `APLICOM_CLASSIXPRESTO` |
| Repositório | `classixpresto/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

## 2. Fronteira de responsabilidade

**Fica no backend do CLASSIXPRESTO (D6):** solicitações de despesa, alçadas de aprovação, regras de política, adiantamentos, reembolsos, fechamento por período e exportação contábil.

**Fica no APLICOM Core:** identidade, autorização de capacidade, processamento de documento fiscal, pagamento de reembolso, segredos, auditoria, medição e idempotência.

**Fica no APLICOM Vision:** exclusivamente layout de formulário de despesa, painel de aprovação e extrato.

**Proibido:** consultar API de nota fiscal ou banco diretamente; gravar credencial de integração; substituir a política de aprovação por regra genérica do Core.

## 3. Requisitos funcionais

- **RF-PRE-001 — Solicitação.** Registrar despesa com valor, moeda, data, categoria, centro de custo e comprovante, vinculada ao `tenant_id` do token.
- **RF-PRE-002 — Política.** Validar limites por categoria e centro de custo antes de encaminhar para aprovação.
- **RF-PRE-003 — Aprovação.** Aplicar alçada por valor e hierarquia, registrando aprovador, data e parecer.
- **RF-PRE-004 — Documento fiscal.** Solicitar processamento do comprovante ao Core via `fiscal.document_process`, sem conhecer o fornecedor.
- **RF-PRE-005 — Reembolso.** Solicitar `payment.refund` ou pagamento ao Core somente após aprovação e validação do documento.
- **RF-PRE-006 — Adiantamento.** Controlar saldo de adiantamento por colaborador, com baixa automática na prestação de contas.
- **RF-PRE-007 — Fechamento.** Bloquear lançamento retroativo após a data de corte, com exceção autorizada e justificada.
- **RF-PRE-008 — Exportação.** Gerar lote contábil para o ERP do mesmo tenant, sem expor dados a outra empresa.

## 4. Critérios de aceitação

- **CA-PRE-001** — Despesa, comprovante e aprovação de um tenant não são visíveis para outro.
- **CA-PRE-002** — Despesa acima da alçada não avança sem aprovação registrada.
- **CA-PRE-003** — Reembolso sem documento validado não chega ao Core.
- **CA-PRE-004** — O mesmo comprovante não gera dois reembolsos quando repetida a chave de idempotência.
- **CA-PRE-005** — Após o fechamento, nenhuma despesa retroativa altera o período encerrado.
- **CA-PRE-006** — O frontend não contém URL, token nem chave de serviço fiscal ou bancário.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `fiscal.document_process` | Validação e processamento de comprovante | A homologar: bloqueada sem chamada ao Core (D17) |
| `payment.refund` | Reembolso aprovado | A homologar: bloqueada sem chamada ao Core (D17) |
| `email.send` | Aviso de aprovação e rejeição | Demo determinística do Core (echo), não é envio real |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).

## 6. Estado

Fatia vertical implementada em `backend/` e `frontend`, com banco próprio
`aplicom_classixpresto`, role `classixpresto_app` sem `BYPASSRLS` e RLS fail-closed
por tenant. O backend registra políticas de alçada, despesas, aprovações,
adiantamentos, fechamento com exceção justificada e lotes contábeis agregados.
`capacidadeExecutavel()` da base bloqueia `fiscal.document_process` e
`payment.refund`: `process-document` e `reimburse` devolvem
`403 CAPABILITY_NOT_PUBLISHED` sem chamar o Core, sem gravar `executions`, sem
validar corpo e sem alterar status. Não há API fiscal ou bancária, webhook ou
credencial de provedor. Somente `email.send` é executado, para avisos de
aprovação e rejeição, com `execution_id` e `trace_id` gravados.

O frontend faz login e MFA pelo Core, usa somente o APLICOM Vision e exibe a
situação das três capacidades com aviso explícito de homologação.

A exportação para o ERP do mesmo tenant (RF-PRE-008) é um lote agregado interno:
nenhum sistema externo é chamado e o vínculo com APLICOM IAVENDAI é metadado via
Core. O reembolso aprovado depende de CLASSIXPAY como capacidade via Core, sem
importação de código.
