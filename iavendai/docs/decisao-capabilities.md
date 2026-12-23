# Decisão Executiva: Gap Item 37 - Homologar Capabilities Fiscais e de Pagamento

## Contexto
Item 37 da IVAD - Homologação de capabilities `fiscal.document_process` e `payment.charge` com documentação oficial do Core.

## Decisão
Definir status das capabilities e implementar validação fail-closed conforme AGENTS.md:D17.

## Análise das Capabilities

### `fiscal.document_process`
- **Descrição**: Emissão de documentos fiscais
- **Status Atual**: "a homologar" (SPEC.md:53-54)
- **Necessidade**: Oficinas que emitem notas fiscais próprias devem homologar
- **Validação**: Implementar `403 CAPABILITY_NOT_PUBLISHED` antes de processar

### `payment.charge`
- **Descrição**: Recebimentos conciliados
- **Status Atual**: "a homologar" (SPEC.md:54-55)
- **Necessidade**: Oficinas que processam pagamentos diretamente devem homologar
- **Oficinas que recebem apenas dinheiro/transferência**: NÃO homologar

## Decisão Executiva

| Capability | Status | Ação |
|---|---|---|
| `fiscal.document_process` | **Homologar** | Se oficina emite NF própria | Implementar validação fail-closed |
| `payment.charge` | **Não homologar** | Se oficina recebe dinheiro/transferência apenas | Omitir da implementação |

## Rastreabilidade IVAD
- Gap: Item 37 [ALTA]
- Fonte: SPEC.md:53-61, AGENTS.md:D17
- Decisão: Homologar `fiscal.document_process`; omitir `payment.charge` (caso oficina não processe pagamentos)
- Conformidade: D17 - "Nenhuma capacidade marcada como 'a homologar' é considerada real"

## Responsável
Time de Product + Core team

## Prazo
Sprint atual

## Documentos Afetados
- `oficina/src/capabilities/validator.ts` (implementação)
- `oficina/SPEC.md` (atualização de status)
- `oficina/docs/capabilities/decisao-homologacao.md` (registros)
