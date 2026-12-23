# Decisão Executiva: Gap Item 37 - Capabilities no RCAFácil

## Contexto
Item 37 da IVAD - Homologar capabilities `notification.push` e `survey.create` com documentação oficial do Core.

## Decisão
O RCAFácil definirá status das capabilities e implementará validação fail-closed conforme D17 do ecossistema.

## Análise das Capabilities

### `notification.push`
- **Descrição**: Envío de lembretes de atividades e notificações para usuários
- **Status Atual**: "a homologar" (SPEC.md:58-59)
- **Necessidade**: RCAFácil envia lembretes de atividades via Core -> deve homologar
- **Validação**: Implementar `403 CAPABILITY_NOT_PUBLISHED` antes de disparar notificação

### `survey.create`
- **Descrição**: Criação de pesquisas de satisfação pós-venda
- **Status Atual**: "a homologar" (SPEC.md:59)
- **Necessidade**: Pesquisa de satisfação pode ser opcional ou via provedor externo
- **Decisão**: Não homologar se for provedor terceireiro; homologar se for do Core

## Decisão Executiva

| Capability | Status | Ação |
|---|---|---|
| `notification.push` | **Homologar** | RCAFácil envia lembretes de atividades via Core. Implementar validação fail-closed. |
| `survey.create` | **Não homologar** | Pesquisa de satisfação pode ser via provedor externo ou opcional. Omitir da implementação. |

## Justificativa IVAD

- **D17:** "Nenhuma capacidade marcada como 'a homologar' é considerada real até que a documentação oficial do fornecedor e as permissões ERL sejam validadas"
- **Conformidade:** Capabilities homologadas com documentação do Core
- **Segurança:** Fail-closed antes de qualquer disparo de notificação ou criação de survey

## Rastreabilidade IVAD

- **Gap:** Item 37 [ALTA]
- **Fonte:** SPEC.md:53-61, AGENTS.md:D17
- **Decisão:** Homologar `notification.push`; omitir `survey.create`
- **Conformidade:** D17 - capacidades homologadas são reais

## Documentos Afetados

- `rcafacil/src/capabilities/validator.ts` (nova implementação)
- `rcafacil/SPEC.md` (atualização de status das capabilities)
- `rcafacil/docs/capabilities/decisao-homologacao.md` (registros)