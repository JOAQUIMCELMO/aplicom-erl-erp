# APLICOM AIDIA — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM AIDIA |
| Família / categoria | Serviços CLASSIX |
| Finalidade | Gestão de planos de IA |
| Código de aplicativo | `APLICOM_AIDIA` |
| Repositório | `aidia/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

## 2. Fronteira de responsabilidade

**Fica no backend do AIDIA (D6):** catálogo de planos, assinaturas, cotas de uso, upgrade e downgrade, rateio por projeto, relatório de consumo e política de limites.

**Fica no APLICOM Core:** chaves de modelos de IA, autorização de capacidade, execução de `ai.completion` e `embedding.create`, segredos, idempotência, auditoria, medição de custo interno e cobrança alocada.

**Fica no APLICOM Vision:** exclusivamente layout do catálogo de planos e do painel de consumo.

**Proibido:** chamar provedor de IA diretamente, expor chave de API no navegador, apresentar modelo não homologado como disponível e duplicar o cálculo de custo do Core.

## 3. Requisitos funcionais

- **RF-AID-001 — Planos.** Manter planos com limite de requisições, limite de tokens e preço por período, vinculados ao tenant.
- **RF-AID-002 — Assinatura.** Registrar contratação, renovação, pausa e cancelamento, com cobrança solicitada ao Core.
- **RF-AID-003 — Cota.** Controlar uso por tenant e projeto, bloqueando nova execução quando o limite for atingido.
- **RF-AID-004 — Execução.** Consumir `ai.completion` e `embedding.create` exclusivamente pelo Core, repassando `execution_id` ao chamador.
- **RF-AID-005 — Upgrade.** Aplicar mudança de plano no início do ciclo, com efeito imediato apenas quando autorizado pelo tenant.
- **RF-AID-006 — Consumo.** Registrar custo interno e cobrança alocada devolvidos pelo Core, sem recalcular localmente.
- **RF-AID-007 — Relatório.** Mostrar consumo por projeto, período e capacidade, com comparação contra a cota contratada.
- **RF-AID-008 — Governança.** Exigir documentação oficial e homologação ERL antes de publicar qualquer modelo no catálogo.

## 4. Critérios de aceitação

- **CA-AID-001** — Plano, assinatura e consumo de um tenant não são visíveis para outro.
- **CA-AID-002** — Nenhuma chave de provedor de IA aparece em código, log ou navegador.
- **CA-AID-003** — Modelo sem documentação oficial e homologação não aparece como disponível.
- **CA-AID-004** — Cota excedida retorna erro normalizado antes da chamada ao Core.
- **CA-AID-005** — Custo exibido no painel é exatamente o devolvido pelo Core.
- **CA-AID-006** — Repetir a chave de idempotência não gera nova execução nem novo consumo.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `ai.completion` | Geração de texto sob demanda | A homologar com documentação oficial |
| `embedding.create` | Vetores para busca semântica | A homologar com documentação oficial |
| `payment.charge` | Cobrança de assinatura e excesso | A homologar com documentação oficial |
| `email.send` | Aviso de renovação e limite atingido | Demo determinística do Core (echo), não é envio real |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).

## 6. Estado

Especificação da Parte 2. Nenhum código de domínio foi implementado ainda.
