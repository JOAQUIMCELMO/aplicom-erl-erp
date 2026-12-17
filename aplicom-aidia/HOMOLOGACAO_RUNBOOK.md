# Runbook de homologação ERL — capacidade executável no Core

**Público:** Admin ERL  
**Referência:** UM-008 (D8) — somente a Admin ERL promove capacidade e versão de conector  
**Escopo:** qualquer capacidade do catálogo, incluindo `ai.completion`, `embedding.create`, `payment.charge` e `moderation.check`

Este runbook não promove nada por si só e não contém segredos. Ele descreve o procedimento
administrativo e os dois planos que precisam concordar antes de uma capacidade ficar executável.

## 1. Princípio: existem dois portões independentes

1. **Catálogo do Core.** `capabilities`, `connectors`, `connector_versions`,
   `connector_operations`, planos, permissões e integrações do tenant.
2. **Catálogo universal e gate do aplicativo.** `aplicom/src/motor/capacidades.ts` e a função
   `exigirHomologacao()` de cada aplicativo (AIDIA, ERLy etc.).

Publicar apenas no banco do Core **não libera** o aplicativo: o catálogo universal continua
marcando a capacidade como `a_homologar` e o gate local continua devolvendo
`403 CAPABILITY_NOT_PUBLISHED`. Os dois planos exigem autorização e validação próprias.

Em qualquer etapa: o contrato OpenAPI do Core não muda, o tenant vem sempre do token validado
e nenhum segredo sai do `secret-provider.ts` do Core.

## 2. Pré-requisitos

| Item | Evidência mínima | Onde fica |
|---|---|---|
| Dossiê aprovado | documento da capacidade com uso, fronteiras e fail-closed | `aplicom-aidia/DOSSIE_HOMOLOGACAO_ERL*.md`, `erly/DOSSIE_HOMOLOGACAO_ERL_MODERATION.md` |
| Conector implementado | classe `Connector` real, sem segredo embutido | `aplicom-core/src/modules/connectors/` |
| Conector registrado | inclusão no registry de bootstrap, código imutável | `aplicom-core/src/modules/connectors/runtime.ts` |
| Segredo protegido | ciphertext do `secret-provider.ts`, chave mestra só no Core | `SECRETS_ENCRYPTION_KEY` + `connector_configurations.secret_refs` |
| Oferta comercial | plano ativo com limites e valores em centavos inteiros | `plans`, `service_plans` |
| Direito de uso | app habilitado, permissão vigente e integração ativa | `app_capabilities`, `service_permissions`, `tenant_integrations` |
| Evidência de teste | bloqueio antes e execução controlada depois | suítes do Core, do aplicativo e cadeia oficial |

Sem conector real registrado, a execução falha com `CONNECTOR_UNAVAILABLE`. O único conector
existente hoje é `demo_echo`, que não implementa IA, cobrança nem moderação externa.

## 3. Passo 1 — registrar a decisão

1. A Admin ERL aprova o dossiê e define a versão do conector.
2. Registrar a decisão em `promotion_logs` com `capability_id`, estado de origem, estado de
   destino, `promoted_by` e justificativa.
3. Guardar o dossiê, a justificativa e a saída dos testes como trilha de auditoria.

## 4. Passo 2 — preparar conector e segredo

1. Implementar o conector em `aplicom-core/src/modules/connectors/<nome>/`, respeitando
   `Connector`, `ConnectorContext` e `ConnectorResult`.
2. Registrar o conector no bootstrap. O registry de `runtime.ts` é imutável depois do registro;
   nenhum aplicativo pode trocar a implementação em runtime.
3. Definir `manifest`, `checksum`, `input_schema`, `output_schema`, `retry_policy`,
   `idempotency_required` e `timeout_ms` entre 1 e 15.000 ms.
4. Cifrar o segredo com `criptografarSecreto(valor, tenantId)` e guardar apenas a referência
   em `connector_configurations.secret_refs`. A chave mestra `SECRETS_ENCRYPTION_KEY` existe
   somente no runtime do Core.
5. Proibido: Vault, chave em `.env` versionado, `SUPABASE_SERVICE_ROLE_KEY`, segredo no
   frontend, segredo no AIDIA/ERLy ou fallback de provedor no aplicativo.

## 5. Passo 3 — publicar o catálogo do Core

Não há endpoint nem CLI de promoção no código atual; o antigo `promotion.service.ts` foi
removido como órfão. A publicação é ato da role administrativa, com o checklist abaixo.

| Tabela | Estado/requisito |
|---|---|
| `capabilities` | `status='published'`, `promoted_by`, `promoted_at`, `version` |
| `promotion_logs` | linha da decisão, com justificativa não vazia |
| `connectors` | `status='active'` e `current_version_id` apontando para a versão publicada |
| `connector_versions` | `status='published'`, `checksum`, `published_at`, `published_by` |
| `connector_operations` | exatamente **uma** operação ativa por capacidade; schemas, timeout válido, retry e idempotência |
| `plans` | plano `active` |
| `service_plans` | oferta ativa para a capacidade, com `cost_internal_cents`, `charge_allocated_cents` e `included_limit` inteiros |
| `app_capabilities` | vínculo `active` para o aplicativo que usará a capacidade |
| `service_permissions` | permissão vigente para tenant + app + capacidade, não revogada |
| `tenant_integrations` | integração `active` do tenant com a versão publicada do conector |

Regras que não podem ser relaxadas:

- valores financeiros em centavos inteiros; custo ausente é `null`, nunca `0` nem estimativa local;
- sem oferta ativa, o Core nega com `CAPABILITY_NOT_PUBLISHED` — não presumir limite zero;
- RLS permanece `ENABLE` + `FORCE`, com policy de tenant; não usar `SELECT *` entre tenants;
- nenhum catálogo paralelo, ledger paralelo ou trigger local de custo.

## 6. Passo 4 — liberar o catálogo universal e o gate do aplicativo

1. Em `aplicom/src/motor/capacidades.ts`, mudar a capacidade para
   `status: 'implementada'` e `documentacaoOficial: true`.
2. No aplicativo consumidor, ajustar a função `exigirHomologacao()` e a lista de modelos
   publicados. Hoje AIDIA e ERLy sempre lançam `403`, mesmo que o catálogo universal mude.
3. Atualizar os testes D8 que exigem o bloqueio absoluto e cobrir o novo caminho.
4. Essa etapa é mudança de código com escopo próprio. Sem ela, o Core pode estar publicado e
   o aplicativo continuará fail-closed.

## 7. Passo 5 — validar

**Antes da liberação:**

- o adaptador e a rota genérica respondem `403 CAPABILITY_NOT_PUBLISHED`;
- nenhuma linha nova em `executions`, nenhum consumo gravado e nenhum estado alterado;
- o corpo nem chega a ser validado quando o bloqueio está em `onRequest`.

**Depois da liberação:**

- chamar com token de **usuário** (`subject_type=user`), `x-aidia-project-id` e sem
  `stream`, `workflow_id` ou `budget_mode`;
- conferir `execution_id`, `trace_id`, `status='completed'` e a cota devolvida;
- se o Core não devolver custo, manter `null` e exibir “não informado pelo Core”;
- confirmar que o hash do OpenAPI continua
  `3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24DDB35369F217`;
- executar as suítes do Core, do aplicativo e a cadeia oficial, anexando o resultado à decisão.

## 8. Rollback

1. `capabilities.status='suspended'` e/ou `connectors.status='suspended'`.
2. `connector_versions.status='suspended'` ou reverter `current_version_id`.
3. Revogar `service_permissions` e desativar `tenant_integrations` do tenant afetado.
4. Reverter o catálogo universal e o gate do aplicativo para `a_homologar`; redeploy.
5. Se houver suspeita de exposição, rotacionar o segredo no Core. Não apagar a trilha de
   `promotion_logs`, `executions` ou do ledger.

## 9. Checklist final

- [ ] Dossiê aprovado e registrado em `promotion_logs`
- [ ] Conector real implementado e registrado no bootstrap
- [ ] Segredo cifrado no Core, sem cópia no aplicativo ou no frontend
- [ ] Capacidade, conector, versão e operação publicados
- [ ] Plano, permissão, app e integração do tenant ativos
- [ ] Catálogo universal atualizado com autorização de escopo
- [ ] Gate do aplicativo ajustado e testes D8 atualizados
- [ ] Bloqueio anterior comprovado e execução posterior validada
- [ ] OpenAPI inalterado e cadeia oficial sem falhas
- [ ] Trilha de auditoria anexada
