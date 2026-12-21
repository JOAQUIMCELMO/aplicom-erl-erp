# APLICOM AIDIA — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM AIDIA |
| Categoria | Base — governança de IA (6ª Base) |
| Finalidade | Planos, cotas, avaliação e controle de consumo de IA |
| Código de contrato | `APLICOM_AIDIA` |
| Repositório | `aplicom-aidia/` |
| Camada | Base — governança de IA do ecossistema, com backend, frontend e banco próprios |
| Dependências | `@aplicom/base`, `@aplicom/vision`; execução, segredos e custo no APLICOM Core |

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

> Esta seção registra o **alvo autorizado**. Em 29/11/2026, A1–A7 foram implementados: migrações `0002_finops.sql`, `0003_task_policies.sql` e `0004_eval_e_limites.sql`, guard local em `POST /api/v1/aidia/guard`, painel em `GET /api/v1/aidia/finops/semanal`, aba FinOps no frontend, adaptador OpenAI em `POST /api/v1/aidia/openai/chat/completions`, evals em `GET /api/v1/aidia/evals` e teto mensal em `GET/PUT /api/v1/aidia/limites`. As seções 1–6 permanecem integrais. Nada aqui altera o OpenAPI do Core (`3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24`), o COLOR STUDIO (ambiente de cores do Vision) ou as fronteiras das seções 2 e 4. O AIDIA é o plano de controle de IA dos 12 aplicativos do catálogo (11 implementados e APLICOM CLINIC registrado, com consumo observado via email.send demo); o Core continua sendo o único executor de capacidade, guardião dos segredos e fonte do custo; o ERLy continua sendo o agente principal de linha de frente.

### 7.1 Ordem de entrega

1. **Metadado de uso (A1)** — acrescentar a `aidia_usage`: `workflow_ref`, `origin_app_code`, `unidade_negocio_ref`, `task_type`, `attempt`, `primary_error_code` e `latency_ms`. Todos opacos ou canônicos, sem dado pessoal. `origin_app_code` corresponde ao `projectId` já existente; `workflow_ref` é preenchido pelo endpoint do próprio AIDIA, nunca pelo OpenAPI do Core.
2. **Guard local (A2)** — compor `verificarCota` com circuit breaker por `workflow_ref` (limite de passos e de custo por sessão), aviso de 80% e `budget_mode` local (`auto` | `economy` | `strict_primary`). Nega antes do efeito, registra o motivo e reaproveita o outbox síncrono da P4. O custo usado no guard é sempre o devolvido pelo Core.
3. **Painel semanal (A3)** — `mv_aidia_weekly_finops` no banco do AIDIA, com P95, taxa de fallback, bloqueios, run-rate e custo por workflow. Refresh por job do AIDIA; **`pg_cron` não faz parte do alvo**.
4. **Evals e drift (A4)** — agregação por `app_code + task_type`, ligando `execution_id` a latência, falha, retry e `quality_score` quando informado.
5. **Teto por tenant (A5)** — limite por cliente ativo, além do limite por app/projeto.
6. **Integridade financeira (A6)** — custo ausente permanece `null` e aparece como "não informado pelo Core"; nunca `0`.
7. **Política por tarefa e adaptador (A7)** — limites de passos/custo por `app_code + task_type`, detecção de erro repetido e adaptador OpenAI→Core sem streaming, sem segredo e sem escolha de modelo no AIDIA.

### 7.2 Painel Gerencial do AIDIA (alvo)

> Basta consultar `SELECT * FROM mv_aidia_weekly_finops ORDER BY weekly_cost_brl DESC;` para visualizar o ranking de gasto dos 12 aplicativos do catálogo, o custo unitário por fluxo do ERLy e quais apps correm risco de estourar o orçamento antes do fim do mês.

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
- **CA-AID-012** — o adaptador OpenAI recusa `stream`, não lê segredo, não escolhe provedor e não altera o OpenAPI do Core.
- **CA-AID-013** — o tenant do adaptador vem do token validado; `origin_app_code=OPENCODE` é fixo no servidor, nunca informado pelo cliente.
- **CA-AID-014** — `quality_score` é informado pelo Core; quando ausente permanece `null` e a situação de eval é `sem_qualidade`.
- **CA-AID-015** — o teto mensal por tenant usa somente custo informado pelo Core; sem custo informado não há bloqueio nem estimativa local.
- **CA-AID-016** — `monthly_budget_cents` e `price_cents` são inteiros; nenhum valor financeiro é recalculado no AIDIA.

### 7.5 A7 — agente de código no terminal

> `workflow_ref` agrupa uma sessão longa do OpenCode. `task_type` separa leitura rápida de escrita de código. O AIDIA aplica limites e roteamento de política; o Core continua sendo o único executor e único guardião de segredos e catálogo.

Padrões de engenharia (limites, nunca preço de modelo): `opencode_fast_search` 8 passos / 150 centavos / aviso 70%; `opencode_plan` 16 / 250 / 80%; `opencode_bash_fix` 24 / 250 / 80%; `opencode_code_edit` 40 / 350 / 80%. A tabela `aidia_task_policies` sobrescreve esses padrões por tenant, com RLS `ENABLE` + `FORCE` e policy `p_tenant`.

Aliases locais aceitos no adaptador: `aidia-auto-code` → `opencode_code_edit` + `budget_mode=auto`; `aidia-fast-agent` → `opencode_fast_search` + `budget_mode=economy`. São rótulos de política, não modelos de provedor e não entram no catálogo.

O adaptador `POST /api/v1/aidia/openai/chat/completions` usa corpo OpenAI estrito (sem `stream`), exige `x-aidia-project-id`, aceita `x-session-id` opcional e deriva `workflow_ref` por hash opaco quando o cabeçalho falta. O tenant vem do token, a origem é fixa `OPENCODE`, e a chamada só é feita se a capacidade estiver homologada no Core; caso contrário, `403 CAPABILITY_NOT_PUBLISHED`. O custo registrado é o devolvido pelo Core.

Fora do escopo: modelos nomeados no AIDIA, Vault, chaves de provedor, Edge Function, `esm.sh`, ledger paralelo, cache de resposta, escolha de modelo por ML e streaming SSE.

### 7.6 A4/A5/A6 — evals, teto mensal e integridade financeira

`GET /api/v1/aidia/evals?de=&ate=` agrega por `app_code + task_type` (quando ausentes, `APLICOM_AIDIA` e `capability`), ligando cada `execution_id` a latência, falha (`primary_error_code`), retry (`attempt`) e `quality_score` informado pelo Core. A média de qualidade abaixo de `AIDIA_QUALITY_MIN_SCORE` (padrão 70) marca `drift`; sem amostras, a situação é `sem_qualidade`. O período é limitado a 366 dias.

`aidia_tenant_limits` guarda um teto mensal por tenant (`monthly_budget_cents`, `alert_pct`, `on_limit_action`), com RLS `ENABLE` + `FORCE` e policy `p_tenant`. `GET/PUT /api/v1/aidia/limites` operam somente sobre o tenant do token. Atingido o teto, a ação `block` devolve `429 QUOTA_EXCEEDED` com `details.motivo = TETO_TENANT`; `degrade_to_economy` força `budget_mode=economy` no guard e mantém `avisoOrcamento=true`.

Integridade financeira: `cost_internal_cents` e `charge_allocated_cents` não podem ser negativos (CHECK no banco); valores ausentes permanecem `null` em `GET /api/v1/aidia/consumo` e no painel FinOps. A AIDIA nunca preenche, estima ou recalcula custo, e projeção de fim de mês não é custo lançado.

O painel do AIDIA expõe essas rotas nas abas **Evals** e **Limites**, ao lado de FinOps. A aba Limites envia `monthly_budget_cents`, `alert_pct` e `on_limit_action` sem `tenant_id`: o tenant é sempre o do token. Nenhuma aba exibe segredo, provedor ou catálogo externo.

### 7.7 D8 — reforço de não promoção

A UM-008 (D8) determina que somente a Admin ERL promove capacidade e versão de conector no catálogo. No AIDIA isso é reforçado por dois testes: `exigirHomologacao` continua devolvendo `403 CAPABILITY_NOT_PUBLISHED` mesmo que o catálogo universal passe a marcar `ai.completion` como executável, e nenhum módulo de produção (`backend/src`, `frontend/src`) registra conector nem escreve em `capabilities`, `connector_versions`, `app_capabilities`, `service_permissions` ou `service_plans`. O AIDIA não mantém lista editável de homologação, não promove modelo e não publica `ai.completion`/`embedding.create`: o pedido à Admin ERL está em `DOSSIE_HOMOLOGACAO_ERL.md`. O Core permanece o único executor e guardião do catálogo.

### 7.8 Protocolos de controle das ações (OBDC → EEEE)

> Os **cinco** códigos mnemônicos são **mecanismos executáveis do AIDIA**, não credenciais, comandos ocultos ou capacidades do Core. A ordem é fixa: `OBDC` → `IIII` → `PPPP` → `OODA` → `EEEE`. `OBDC` é a regra primária e precede qualquer ação; o modo padrão é `STANDBY_FIRST`, sem ativação espontânea, com gatilho explícito e confirmação prévia para toda gravação. Eventos encerrados são registrados sem modelo generativo. A listagem normativa fica em `backend/src/core/protocolos.ts` e é servida por `GET /api/v1/aidia/protocolos`, somente leitura, autenticada e filtrada pelo tenant do token.

| Ordem | Código | Expansão | Controle executado no AIDIA |
|---|---|---|---|
| 1 | `OBDC` | Obedecer · Bloquear desvios · Determinar · Cumprir | Gate `exigirObedencia()` no adaptador, em `onRequest`: bloqueia cabeçalhos de tenant/app antes de qualquer efeito; corpo, projeto, token e homologação são validados em sequência no handler. Nenhuma ativação espontânea; gravação exige gatilho e confirmação prévia. |
| 2 | `IIII` | Isolar · Integrar · Intervir · Impulsionar | Tenant do token validado, `x-aidia-project-id` apenas para rateio, contrato OpenAPI imutável, payload mínimo sem PII/segredos, cirurgia de contexto na entrada e intervenções do guard. |
| 3 | `PPPP` | Proteger · Prevenir · Preservar · Provar | Token de usuário, circuit breaker, cota, teto mensal, custo informado pelo Core em `aidia_usage`, degradação `economy`, painel `finops/semanal` e registro auditável. |
| 4 | `OODA` | Observar · Orientar · Decidir · Agir | Telemetria A1 (`workflow_ref`, `attempt`, `primary_error_code`, `latency_ms`), evals, agregação por `app_code + task_type`, aliases determinísticos `aidia-auto-code` / `aidia-fast-agent` e ciclo `exigirObedencia()` → guard → adaptador → registro de uso. |
| 5 | `EEEE` | Executar · Equilibrar · Escalar · Estabilizar | Adaptador OpenAI→Core não-streaming, com limites; registro de custo real e tokens no ledger, rastreio de `workflow_ref` e solicitante, resposta no contrato existente e revisão pós-auditoria. Balanceamento, filas, fallback e retry permanecem no Core. |

Adaptações obrigatórias à ERL, preservadas na tabela `PROTOCOLOS_CONTROLE`: segredos apenas no `secret-provider.ts` do Core (nunca Vault, `api_key_hash` ou `SUPABASE_SERVICE_ROLE_KEY`); nenhum ML local nem cache de resposta no AIDIA; nenhuma escolha de provedor, fallback ou retry local; nenhum `stream`, `workflow_id` ou `budget_mode` enviado ao Core; custo ausente mantido como `null`; nenhuma promoção de capacidade ou conector fora da Admin ERL.

O gate de identidade do `OBDC` cobre o adaptador, que é o único caminho de execução de capacidade. Nas demais rotas a identidade vem do token validado e, quando o corpo informa `tenant_id`, `conferirTenant()` exige correspondência; a rota fail-closed de capacidades continua bloqueando antes da autenticação. Nenhuma rota aceita tenant ou aplicativo por cabeçalho.

- **CA-AID-017** — `OBDC` é aplicado antes de qualquer ação e nenhum outro protocolo pode invertê-lo ou contorná-lo.
- **CA-AID-018** — um código é executável somente quando mapeado a um mecanismo real já implementado no AIDIA; rótulos sem mecanismo ficam fora da listagem.
- **CA-AID-019** — `GET /api/v1/aidia/protocolos` não expõe segredos, tenants alheios nem estado de homologação editável; o tenant vem do token.
- **CA-AID-020** — o modo padrão é `STANDBY_FIRST`: nenhuma ativação espontânea, toda gravação exige gatilho e confirmação prévia, e eventos encerrados são registrados sem modelo generativo.
