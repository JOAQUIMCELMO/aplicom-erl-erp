# Regras Operacionais APLICOM / AIDIA (EI DI EI)

Este arquivo vale para o OpenAI Codex/OpenCode executando dentro do workspace APLICOM. O AIDIA é o plano de controle; o APLICOM Core é o único executor de capacidade, guardião de segredos e fonte de custo.

## 1. Economia de contexto (OOOO)

- Nunca leia arquivos com mais de 500 linhas inteiros: filtre por intervalo de linhas ou busque o símbolo desejado primeiro.
- Não repita leitura de arquivo já carregado na mesma sessão; reutilize o trecho obtido.
- Use `aidia-fast-agent` (`small_model`) para buscas, explicações curtas, resumos de contexto e títulos de sessão.
- Reserve `aidia-auto-code` (`model`) para escrita de código, arquitetura, refatoração e correção de bugs.

## 2. Controle de loop (PPPP)

- Se um comando de teste ou build falhar 2 vezes seguidas pelo mesmo erro, pare e apresente o diagnóstico antes de uma terceira execução automática.
- Se o AIDIA responder `429` com `error.code = QUOTA_EXCEEDED`, encerre o ciclo de ferramentas e informe `error.details`. `motivo = BLOCKED_LOOP` com `tipo = ERRO_REPETIDO` indica o mesmo erro repetido; `tipo = LIMITE_WORKFLOW` indica passos/custo da sessão.
- Não reenvie a mesma requisição para "ver se passa". Ajuste a causa ou peça decisão ao desenvolvedor.
- `workflow_ref` agrupa a sessão. Prefira manter `x-session-id` estável; sem ele, o adaptador deriva um hash opaco das primeiras mensagens.

## 3. Roteamento e fronteiras

- Os aliases `aidia-auto-code` e `aidia-fast-agent` são rótulos de política do AIDIA, não modelos de provedor. O AIDIA não escolhe provedor nem calcula preço; o Core decide após homologação ERL.
- Não envie `stream: true`, `workflow_id` nem `budget_mode` para o Core. O contrato OpenAPI do Core é imutável; o adaptador é exclusivo do AIDIA.
- O tenant vem do token validado. Nunca envie `x-aidia-tenant-id` ou `x-aidia-app-code`. Use somente `x-aidia-project-id` com o UUID do projeto.
- Segredos nunca vão para código ou `.env` versionado. A única fonte de segredo/criptografia é o `secret-provider.ts` do Core. Não use Vault, `SUPABASE_SERVICE_ROLE_KEY`, FCM, `esm.sh` ou `pg_cron`.
- Não crie ledger paralelo, trigger de custo local nem tabela duplicando catálogo de modelos.

## 4. Padrão de dados APLICOM

- Toda tabela de tenant usa `tenant_id uuid`, RLS `ENABLE` + `FORCE`, policy `p_tenant` e `GRANT` à role de runtime.
- Valores financeiros no AIDIA/Core são **centavos inteiros** (`cost_internal_cents`, `price_cents`). Não use `NUMERIC(12,6)` no AIDIA.
- Custo ausente permanece `null` e aparece como "não informado pelo Core"; nunca é `0` nem estimativa local.
- O painel gerencial é `GET /api/v1/aidia/finops/semanal`, filtrado por tenant. Não exponha `SELECT *` entre tenants.

## 5. Configuração do ambiente

- `AIDIA_OPENCODE_KEY`: token de **usuário** emitido pelo Core (`POST /api/v1/auth/login`, com `application_id=APLICOM_AIDIA`, `tenant_id` e MFA quando ativo, `scope=full`), nunca chave estática nem hash de API key. `client_credentials` emite token `subject_type=app`, rejeitado pelo AIDIA com `401`; o adaptador exige `subject_type=user`.
- `AIDIA_PROJECT_ID`: UUID do projeto APLICOM usado para cota e rateio.
- `baseURL` em `opencode.json` aponta para o backend do AIDIA (`/api/v1/aidia/openai`); ajuste o host ao publicar, sem alterar o caminho.
- Enquanto `ai.completion` não for homologada, o adaptador responde `403 CAPABILITY_NOT_PUBLISHED`. Isso é fail-closed esperado, não erro de rede.

## 6. Git

- Commits são locais por padrão. Faça push somente com autorização explícita e remote configurado.

## 7. Protocolos de controle AIDIA (OBDC → OODA)

- `OBDC` (Obedecer · Bloquear desvios · Determinar · Cumprir) é a **regra primária**: antes de observar, aprender, proteger, executar, controlar ou isolar, a IA obedece às diretivas do AIDIA (EI DI EI), sem atalhos ou improvisos.
- Ordem de aplicação: `OBDC` → `MMMM` → `OOOO` → `AAAA` → `PPPP` → `EEEE` → `CCCC` → `RRRR` → `IIII` → `OODA`.
- `MMMM` (Mapear · Minimizar · Mascarar · Moldar) — protocolo de **cirurgia de dados e contexto** na entrada. Antes de acionar qualquer IA, mapeia apenas os campos estritamente necessários do sistema existente (*surgical payload*), minimiza o volume para cortar tokens na raiz, mascara dados sensíveis (LGPD/PII/credenciais) e molda o envelope no formato exato que o modelo entende.
- `OOOO` (Olhar · Observar · Orientar · Otimizar) — telemetria por chamada, detecção de anomalias e direção da política aplicável.
- `AAAA` (Analisar · Absorver · Adquirir · Agilizar) — análise do histórico e roteamento eficiente; no AIDIA são evals e aliases determinísticos, **sem ML local e sem cache de resposta**.
- `PPPP` (Proteger · Prevenir · Preservar · Provar) — segredos no Core (`secret-provider.ts`), circuit breaker, disponibilidade e trilha no ledger. **Nunca Vault**.
- `EEEE` (Executar · Equilibrar · Escalar · Estabilizar) — despacho somente via Core, com limites e estabilização de falhas; sem escolha de provedor no AIDIA.
- `CCCC` (Controlar · Contabilizar · Corrigir · Consolidar) — cotas, custo exato informado pelo Core, degradação controlada e painel FinOps; custo ausente permanece `null`.
- `RRRR` (Registrar · Rastrear · Responder · Revisar) — protocolo de **fechamento, entrega e pós-auditoria** na saída. Registra custo real e tokens no ledger (`CCCC`), rastreia o retorno até o `workflow_id` e solicitante (`GESTOR`/`DESIGNADO`), responde no contrato exato do sistema existente e revisa o resultado para alimentar o ciclo de aprendizado (`AAAA`) e detectar falhas silenciosas.
- `IIII` (Isolar · Integrar · Intervir · Impulsionar) — tenant do token validado, contrato único, intervenção crítica e eficiência; nunca `x-aidia-tenant-id`.
- `OODA` (Observar · Orientar · Decidir · Agir) — ciclo de decisão aplicado a cada ação, subordinado ao `OBDC`. Criado por John Boyd, foca em operar com mais velocidade e precisão do que o cenário ao redor.
- Nenhum protocolo autoriza burlar o gate ERL, promover capacidade, gravar segredo local, estimar custo, enviar `stream` ao Core, vazar PII/sensível no payload ou omitir registro/rastreio de saída.
