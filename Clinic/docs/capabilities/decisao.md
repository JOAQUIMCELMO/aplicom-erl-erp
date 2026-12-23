# Decisão Executiva: Gap Item 37 - Capabilities no Clinic

## Contexto
Item 37 da IVAD - Homologar capabilities fiscais e de pagamento com documentação oficial do Core.

## Decisão
O Clinic definirá status das capabilities e implementará validação fail-closed conforme D17 do ecossistema.

## Análise das Capabilities

### `fiscal.document_process`
- **Descrição**: Emissão de documentos fiscais de saúde (laudos, atestados, notas fiscais de saúde)
- **Status Atual**: "a homologar" (SPEC.md:53-54)
- **Necessidade**: Clinic emite documentos fiscais de saúde próprios → deve homologar
- **Validação**: Implementar `403 CAPABILITY_NOT_PUBLISHED` antes de processar

### `payment.charge`
- **Descrição**: Recebimentos de convênios e pagamentos de pacientes
- **Status Atual**: "a homologar" (SPEC.md:54-55)
- **Necessidade**: Clinic recebe pagamentos de convênios e pacientes → homologar ou omitir
- **Decisão**: Homologar se processa pagamentos próprios; omitir se usa processadores externos

## Decisão Executiva

| Capability | Status | Ação |
|---|---|---|
| `fiscal.document_process` | **Homologar** | Clinic emite NFs de saúde próprias. Implementar validação fail-closed. |
| `payment.charge` | **Homologar (parcial)** | Clinic recebe pagamentos de convênios próprios. Omitir se usa MercadoPago/Stripe externo. |

## Justificativa IVAD

- **D17:** "Nenhuma capacidade marcada como 'a homologar' é considerada real até que a documentação oficial do fornecedor e as permissões ERL sejam validadas"
- **Conformidade:** Capabilities homologadas com documentação do Core
- **Segurança:** Fail-closed antes de qualquer processamento

## Rastreabilidade IVAD

- **Gap:** Item 37 [ALTA]
- **Fonte:** SPEC.md:53-61, AGENTS.md:D17
- **Decisão:** Homologar `fiscal.document_process` (documentos de saúde); definir `payment.charge` baseado no modelo de recebimento
- **Conformidade:** D17 - capacidades homologadas são reais

## Documentos Afetados

- `clinic/src/capabilities/validator.ts` (nova implementação)
- `Clinic/SPEC.md` (atualização de status das capabilities)
- `clinic/docs/capabilities/decisao-homologacao.md` (registros)