# Decisão Executiva: Gap Item 37 - Capabilities em aplicom-back

## Contexto
Item 37 da IVAD - Homologar capabilities fiscais e de pagamento com documentação oficial do Core, conforme D17.

## Decisão
Definir status das capabilities e implementar validação fail-closed conforme D17 do ecossistema: "Nenhuma capacidade marcada como 'a homologar' é considerada real até que a documentação oficial do fornecedor e as permissões ERL sejam validadas".

## Análise das Capabilities

### `fiscal.document_process`
- **Descrição**: Emissão de documentos fiscais
- **Status Atual**: "a homologar"
- **Necessidade**: Backend precisa validar antes de processar
- **Validação**: Implementar `403 CAPABILITY_NOT_PUBLISHED` antes de processar

### `payment.charge`
- **Descrição**: Recebimentos conciliados
- **Status Atual**: "a homologar"
- **Necessidade**: Validar homologação antes de processar pagamentos

## Decisão Executiva

| Capability | Status | Ação |
|---|---|---|
| `fiscal.document_process` | **Homologar** | Validar publicação antes de processar documentos fiscais |
| `payment.charge` | **Homologar (condicional)** | Validar publicação antes de processar pagamentos; omitir se não houver necessidade |

## Justificativa IVAD

- **D17:** "Nenhuma capacidade marcada como 'a homologar' é considerada real até que a documentação oficial do fornecedor e as permissões ERL sejam validadas (D17)"
- **Conformidade:** Capabilities homologadas com documentação do Core
- **Segurança:** Fail-closed antes de qualquer processamento

## Rastreabilidade IVAD

- **Gap:** Item 37 [ALTA]
- **Fonte:** SPEC.md:53-61, AGENTS.md:D17
- **Decisão:** Homologar capabilities com validação fail-closed
- **Conformidade:** D17 - capacidades homologadas são reais

## Documentos Afetados

- `aplicom-back/src/capabilities/validator.ts` (nova implementação)
- `aplicom-back/AGENTS.md` (atualização de status)
- `aplicom-back/docs/capabilities/decisao-homologacao.md` (registros)