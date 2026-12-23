# Decisão Executiva: Gap Item 37 - Capabilities no Entregas

## Contexto
Item 37 da IVAD - Homologar capabilities `shipping.quote` e `tracking.query` com documentação oficial do Core.

## Decisão
O Entregas definirá status das capabilities de shipping e tracking, implementando validação fail-closed conforme D17 do ecossistema.

## Análise das Capabilities

### `shipping.quote`
- **Descrição**: Cotação de frete/valor com transportadora
- **Status Atual**: "a homologar" (SPEC.md:54-55)
- **Necessidade**: Entregas apenas registra cotação informada; não processa pagamento nem contrato com transportadora
- **Decisão**: Não homologar - cotação é informativa, processamento é de responsabilidade do e-commerce/loja

### `tracking.query`
- **Descrição**: Consulta de status de entrega com transportadora
- **Status Atual**: "a homologar" (SPEC.md:55-56)
- **Necessidade**: Entregas rastreia status localmente (checkpoints append-only); consulta externa é serviço terceirizado
- **Decisão**: Não homologar - rastreio é via API do transportador; app apenas exibe status recebido

## Decisão Executiva

| Capability | Status | Ação |
|---|---|---|
| `shipping.quote` | **Não homologar** | Entregas informa cotação; contrato e processamento são de responsabilidade do lojista/e-commerce. Omitir da implementação. |
| `tracking.query` | **Não homologar** | Entregas rastreia via checkpoints locais; status externo é recebido de transportador via webhook/API terceirizada. Omitir da implementação. |

## Justificativa IVAD

- **D17:** "Nenhuma capacidade marcada como 'a homologar' é considerada real até que a documentação oficial do fornecedor e as permissões ERL sejam validadas"
- **Conformidade:** D17 - capabilities não-homologadas são omitidas (fail-closed)
- **Arquitetura:** Separação de responsabilidades - app registra, transportadora rastreia

## Rastreabilidade IVAD

- **Gap:** Item 37 [ALTA]
- **Fonte:** SPEC.md:53-61, AGENTS.md:D17
- **Decisão:** Não homologar `shipping.quote`; não homologar `tracking.query`
- **Conformidade:** D17 - capacidades não-homologadas são omitidas

## Documentos Afetados

- `entregas/src/capabilities/validator.ts` (nova implementação)
- `entregas/SPEC.md` (atualização de status das capabilities)
- `entregas/docs/capabilities/decisao-homologacao.md` (registros)