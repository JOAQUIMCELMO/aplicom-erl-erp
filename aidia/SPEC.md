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

---

## 7. Alvo normativo — núcleo de FinOps e governança de IA (registrado em 29/11/2026)

> Esta seção registra o **alvo autorizado**. Em 29/11/2026, A1–A3 foram implementados: migração `0002_finops.sql`, guard local em `POST /api/v1/aidia/guard` e painel em `GET /api/v1/aidia/finops/semanal`, com aba FinOps no frontend. A4–A6 permanecem como alvo. As seções 1–6 permanecem integrais. Nada aqui altera o OpenAPI do Core (`3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24`), o COLOR STUDIO (ambiente de cores do Vision) ou as fronteiras das seções 2 e 4. O AIDIA é o plano de controle de IA dos 12 aplicativos; o Core continua sendo o único executor de capacidade, guardião dos segredos e fonte do custo; o ERLY continua sendo o agente de linha de frente.

### 7.1 Ordem de entrega

1. **Metadado de uso (A1)** — acrescentar a `aidia_usage`: `workflow_ref`, `origin_app_code`, `unidade_negocio_ref`, `task_type`, `attempt`, `primary_error_code` e `latency_ms`. Todos opacos ou canônicos, sem dado pessoal. `origin_app_code` corresponde ao `projectId` já existente; `workflow_ref` é preenchido pelo endpoint do próprio AIDIA, nunca pelo OpenAPI do Core.
2. **Guard local (A2)** — compor `verificarCota` com circuit breaker por `workflow_ref` (limite de passos e de custo por sessão), aviso de 80% e `budget_mode` local (`auto` | `economy` | `strict_primary`). Nega antes do efeito, registra o motivo e reaproveita o outbox síncrono da P4. O custo usado no guard é sempre o devolvido pelo Core.
3. **Painel semanal (A3)** — `mv_aidia_weekly_finops` no banco do AIDIA, com P95, taxa de fallback, bloqueios, run-rate e custo por workflow. Refresh por job do AIDIA; **`pg_cron` não faz parte do alvo**.
4. **Evals e drift (A4)** — agregação por `app_code + task_type`, ligando `execution_id` a latência, falha, retry e `quality_score` quando informado.
5. **Teto por tenant (A5)** — limite por cliente ativo, além do limite por app/projeto.
6. **Integridade financeira (A6)** — custo ausente permanece `null` e aparece como "não informado pelo Core"; nunca `0`.

### 7.2 Painel Gerencial do AIDIA (alvo)

> Basta consultar `SELECT * FROM mv_aidia_weekly_finops ORDER BY weekly_cost_brl DESC;` para visualizar o ranking de gasto dos 12 aplicativos, o custo unitário por fluxo do ERLy e quais apps correm risco de estourar o orçamento antes do fim do mês.

Condições normativas da consulta acima:

- `weekly_cost_brl` e `mtd_cost_brl` derivam exclusivamente de `cost_internal_cents`/`charge_allocated_cents` devolvidos pelo Core. A AIDIA não calcula preço de modelo nem arredonda valor contábil localmente.
- `projected_month_end_brl` é **projeção de run-rate**, explícita como estimativa gerencial, nunca como custo lançado.
- O ranking dos 12 aplicativos usa `origin_app_code` persistido (A1); quando ausente, o painel cai para `project_id` dentro do mesmo tenant.
- A view materializada não aplica RLS por si só: o endpoint filtra explicitamente por `tenant_id` e a role de runtime recebe somente `SELECT`. As tabelas de origem mantêm RLS `ENABLE` + `FORCE`, policy `p_tenant` e `GRANT`. A consulta bruta não é pública e o acesso de governança é controlado.
- O refresh é feito por job do AIDIA (`REFRESH MATERIALIZED VIEW mv_aidia_weekly_finops`); nunca por `pg_cron`. Até o job existir, a view é atualizada pelo comando explícito.
- Quando o Core não informar custo, a coluna permanece `null` e a interface exibe "não informado pelo Core".

### 7.3 Fora do alvo do AIDIA

`vault_read_secret`, `SUPABASE_SERVICE_ROLE_KEY`, FCM, `esm.sh`, `pg_cron`, `api_key_hash`, nome/área duplicados do catálogo oficial, `tenant_id VARCHAR`, `request_id` separado de `trace_id`, trigger local de cálculo de custo, ledger paralelo e streaming SSE. Modelos, chaves, fallback de provedor e `ai.completion`/`embedding.create` permanecem no Core e só entram após homologação ERL.

### 7.4 Critérios de aceitação complementares

- **CA-AID-007** — nenhum valor financeiro no AIDIA é calculado ou estimado localmente (RF-AID-006 preservado).
- **CA-AID-008** — metadados de workflow, origem e unidade de negócio são opacos e não contêm dado pessoal.
- **CA-AID-009** — circuit breaker e cota negam antes de qualquer chamada ao Core ou mudança de estado.
- **CA-AID-010** — toda tabela nova tem `tenant_id uuid`, RLS `ENABLE` + `FORCE`, policy `p_tenant` e `GRANT` à role `aidia_app`.
- **CA-AID-011** — o painel semanal não expõe consumo entre tenants.
