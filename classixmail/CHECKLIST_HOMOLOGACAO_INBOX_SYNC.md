# Checklist de homologação ERL — `email.inbox_sync`

**Capacidade:** `email.inbox_sync`  
**Conector:** `imap_readonly` versão `1.0.0`  
**Aplicativo consumidor:** APLICOM CLASSIXMAIL (`APLICOM_CLASSIXMAIL`)  
**Referência:** UM-008 (D8) — promoção pela Admin ERL  
**Runbook geral:** [`aplicom-aidia/HOMOLOGACAO_RUNBOOK.md`](../aplicom-aidia/HOMOLOGACAO_RUNBOOK.md)
**Dossiê:** [`DOSSIE_HOMOLOGACAO_INBOX_SYNC.md`](./DOSSIE_HOMOLOGACAO_INBOX_SYNC.md)

Este checklist **não promove nada**. Ele operacionaliza a decisão da ERL e separa
o que já está provado no repositório do que depende de ato administrativo.

**Legenda**

- `[x]` — concluído e verificável no repositório.
- `[ ]` — pendente; exige ação da ERL, do Core ou do tenant.
- `[!]` — decisão explícita que não pode ser presumida.

## 0. Resumo executivo

| Item | Estado | Evidência |
|---|---|---|
| Conector `imap_readonly` real e registrado | `[x]` | `aplicom-core/src/modules/connectors/imap/`, `runtime.ts` |
| Provisionamento de segredo no Core | `[x]` | `POST /api/v1/connectors/email-accounts/secret` |
| Sincronização com dono, leitores e cursor | `[x]` | `classixmail/backend/src/server/routes.ts`, `domain/arquivador.ts` |
| Sem gate local no aplicativo | `[x]` | middleware só valida token; `src/core/capacidades.ts` removido |
| Catálogo executável em produção | `[ ]` | ato da ERL no banco do Core |
| Catálogo universal atualizado | `[ ]` | `aplicom/src/motor/capacidades.ts` ainda `a_homologar` |
| Oferta comercial e cota | `[!]` | valores definidos pela ERL, nunca estimados pelo app |
| Publicação e validação pós-publicação | `[ ]` | seções 7 e 8 |

## 1. Pré-requisitos de código (já atendidos)

- [x] Conector `imap_readonly` implementado em
      `aplicom-core/src/modules/connectors/imap/imap.connector.ts`, com versão
      imutável `1.0.0`.
- [x] Leitura **somente leitura**: `EXAMINE` e `BODY.PEEK[]`; não há `STORE`,
      `COPY`, `EXPUNGE` nem `APPEND`.
- [x] TLS obrigatório fora de loopback, com `rejectUnauthorized: true`; texto
      claro só é aceito em `127.0.0.1`, `::1` ou `localhost`.
- [x] Segredo cifrado apenas no Core com `criptografarSecreto(..., tenantId)`;
      o CLASSIXMAIL guarda o envelope `v2:<tenant>:…` e **não** o devolve na API.
- [x] Provisionamento exige token de **usuário** (`subject_type=user`); a
      sincronização usa token de máquina em `/api/v1/services/execute`.
- [x] Limites aplicados: 100 mensagens por chamada do conector, 25 por lote no
      aplicativo, 8 MiB por mensagem, 24 MiB por lote, timeout de 15 s e no
      máximo 5 rodadas por sincronização.
- [x] Dono (`owner_user_id`) é o único que sincroniza/copia; leitores
      autorizados apenas leem e classificam; conta legada sem dono fica
      inacessível.
- [x] Migração `classixmail/backend/drizzle/0005_propriedade_e_imap.sql`
      aplicada com dono, configuração IMAP, leitores e cursor.
- [x] Nenhum uso de `email.send`; nenhuma rota de envio, resposta ou
      encaminhamento.

## 2. Decisões que a ERL precisa tomar antes do SQL

- [!] **Plano e oferta:** definir `included_limit`, `cost_internal_cents` e
      `charge_allocated_cents` para `email.inbox_sync`. Os valores do fixture de
      teste (`1000`, `0`, `0`) **não** são proposta comercial.
- [!] **Custo ausente:** se o Core não informar custo, permanece `null` e a UI
      mostra “não informado pelo Core”; nunca `0` nem estimativa local.
- [!] **Tenant piloto:** confirmar o tenant e o vínculo ativo com
      `APLICOM_CLASSIXMAIL`.
- [ ] Aprovar o dossiê e registrar a decisão em `promotion_logs` com
      `capability_id`, estado de origem/destino, `promoted_by` e justificativa
      não vazia.
- [ ] Guardar como trilha: dossiê aprovado, saída dos testes e este checklist
      assinado.

## 3. Catálogo executável do Core (banco)

Publicar exatamente o conector já registrado no código. Não criar catálogo
paralelo, ledger paralelo nem trigger local de custo.

O SQL de publicação está em
[`scripts/publicar_inbox_sync.sql`](./scripts/publicar_inbox_sync.sql) e o passo
a passo em [`COMO_PUBLICAR_INBOX_SYNC.md`](./COMO_PUBLICAR_INBOX_SYNC.md).


| Tabela | Estado/requisito |
|---|---|
| `services` / `service_functions` | serviço `email`, função `inbox_sync` |
| `capabilities` | código `email.inbox_sync`, `status='published'`, `promoted_by`, `promoted_at` |
| `connectors` | código `imap_readonly`, `type='internal'`, `auth_type='none'`, `status='active'`, `current_version_id` da versão publicada |
| `connector_versions` | versão `1.0.0`, `status='published'`, `checksum`, `published_at`, `published_by` |
| `connector_operations` | **uma** operação ativa para a capacidade, código `read_inbox` |
| `connector_operations` | `timeout_ms=15000` (entre 1 e 15.000), `retry_policy={attempts:1,backoffMs:0}`, `idempotency_required=true` |
| `connector_operations` | `input_schema` exige `host`, `port`, `secure`, `username`, `secretRef`; aceita `mailbox`, `startUid`, `limit`; `additionalProperties=false` |
| `service_plans` | oferta ativa decidida na seção 2, valores em centavos inteiros |
| `app_capabilities` | vínculo `active` para `APLICOM_CLASSIXMAIL` |
| `service_permissions` | permissão vigente para tenant + app + capacidade, não revogada, com `granted_by` |
| `tenant_integrations` | integração `active` do tenant com a versão publicada |
| `quota_counters` | janela de cota criada/garantida para o tenant |
| `promotion_logs` | linha da decisão com justificativa e responsável |

Regras que não podem ser relaxadas:

- valores financeiros em **centavos inteiros**; custo ausente é `null`;
- sem oferta ativa o Core nega com `CAPABILITY_NOT_PUBLISHED` — não presumir
  limite zero;
- RLS `ENABLE` + `FORCE` e policy de tenant em todas as tabelas de tenant;
- contrato OpenAPI do Core inalterado.

## 4. Catálogo universal e gate do aplicativo (código)

- [ ] Em `aplicom/src/motor/capacidades.ts`, mudar `email.inbox_sync` para
      `status: 'implementada'` e `documentacaoOficial: true`.
- [ ] Atualizar os testes do motor universal que hoje congelam
      `capacidadeExecutavel('email.inbox_sync') === false`
      (`aplicom/tests/motor.test.ts`), mantendo a regra de que capacidades
      `a_homologar` nunca aparecem como disponíveis.
- [ ] Revisar textos de perfil em `aplicom/src/motor/perfis.ts` para descrever a
      publicação, não o bloqueio.
- [x] **Não reintroduzir gate local** no CLASSIXMAIL: a decisão é do Core/PDP.
      O teste `classixmail/backend/tests/unit/retencao.test.ts` falha se o
      middleware voltar a chamar `exigirHomologacao`.
- [x] `classixmail/backend/src/core/capacidades.ts` (gate antigo, sem uso) foi
      removido; a credencial de máquina em `src/core/client.ts` executa
      `email.inbox_sync` diretamente.

## 5. Fronteira, segurança e conformidade

- [x] O CLASSIXMAIL não acessa provedor de e-mail, não conhece senha em claro e
      não acessa o banco do Core.
- [x] O conector devolve bytes originais; parsing MIME acontece no aplicativo
      (`classixmail/backend/src/domain/mime.ts`).
- [x] Cópia fiel e anexos são imutáveis por trigger; etiqueta/classificação ficam
      em `message_annotations`.
- [x] Deduplicação por `(tenant_id, account_id, external_message_id)`.
- [x] `.eml` servido como `message/rfc822`, byte a byte igual ao arquivado.
- [x] Isolamento entre tenants coberto em mensagem, `.eml`, anexo e etiqueta.
- [x] Revogar leitor remove o acesso sem apagar cópia ou classificação.
- [x] Nenhum segredo, chave de fornecedor ou URL privada no banco do aplicativo,
      no navegador ou no repositório.
- [x] `email.send`, caixa de entrada do usuário, SMTP, resposta e encaminhamento
      continuam fora do produto.

## 6. Evidência de testes a anexar

Executar no cluster de teste (`127.0.0.1:55432`). **Nunca** apontar para
produção.

```powershell
cd 'D:\Aplicom\APLICOM ERL\aplicom-core'
npm test                 # 84/84, incluindo 36 E2E
.\node_modules\.bin\tsc.cmd --noEmit

cd 'D:\Aplicom\APLICOM ERL\aplicom'
npm test                 # motor universal e perfis

cd 'D:\Aplicom\APLICOM ERL\classixmail\backend'
.\node_modules\.bin\vitest.cmd run tests\e2e\arquivador.test.ts   # 8/8
.\node_modules\.bin\vitest.cmd run                               # 57/57

cd 'D:\Aplicom\APLICOM ERL\classixmail\frontend'
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\vitest.cmd run tests\unit                    # 44/44
.\node_modules\.bin\vitest.cmd run tests\e2e\fluxo-real.test.ts  # 1/1

cd 'D:\Aplicom\APLICOM ERL\aplicom-back'
node bin/validar.js ..\classixmail\backend\drizzle               # dentro do padrão
```

- [ ] Anexar a saída de cada comando à decisão de promoção.
- [ ] Confirmar que o E2E cobre dono, leitor autorizado, revogação, tentativa de
      terceiro, cursor/UIDVALIDITY e `CAPABILITY_NOT_PUBLISHED` sem gravação.
- [ ] Confirmar que o conector tem teste unitário e E2E próprios no Core.

## 7. Validação antes da publicação (fail-closed)

Executar com a capacidade ainda `draft`:

- [ ] `POST /api/v1/services/execute` com `capability=email.inbox_sync` devolve
      `403 CAPABILITY_NOT_PUBLISHED`.
- [ ] `POST /api/v1/classixmail/email-accounts/:id/sync` devolve `403` e **não**
      grava mensagem, anexo ou linha de `executions`.
- [ ] O corpo do pedido de sync não chega a ser validado quando o bloqueio é do
      catálogo.
- [ ] Nenhum segredo aparece em log, auditoria ou resposta.
- [ ] Usuário que não é dono recebe erro de propriedade antes de o Core ser
      chamado.

## 8. Validação depois da publicação

- [ ] Provisionar a senha com token de usuário e confirmar `201` com
      `secret_ref` iniciando em `v2:<tenant>:`.
- [ ] Cadastrar a conta como dono e confirmar que a API **não** devolve
      `secretRef`.
- [ ] Sincronizar como dono e confirmar `execution_id`, `trace_id`,
      `status='completed'`, `uidValidity`, `lastUid` e `hasMore`.
- [ ] Repetir a sincronização e confirmar que a mesma mensagem não duplica nem
      duplica anexos/etiqueta.
- [ ] Trocar `UIDVALIDITY` no servidor de teste e confirmar que o cursor recomeça.
- [ ] Confirmar `.eml` byte a byte e `Content-Type: message/rfc822`.
- [ ] Confirmar que leitor autorizado vê e classifica, mas recebe erro ao tentar
      sincronizar.
- [ ] Revogar o leitor e confirmar perda imediata de acesso.
- [ ] Confirmar custo: se o Core não devolver, permanece `null` e a UI mostra
      “não informado pelo Core”.
- [ ] Conferir a trilha: `executions`, auditoria do provisionamento e
      `promotion_logs`.
- [ ] Conferir que o contrato OpenAPI do Core permanece inalterado.

## 9. Rollback

1. `capabilities.status='suspended'` e/ou `connectors.status='suspended'`.
2. Suspender `connector_versions` ou reverter `current_version_id`.
3. Revogar `service_permissions` e desativar `tenant_integrations` do tenant
   afetado.
4. Reverter o catálogo universal para `a_homologar` e reimplantar.
5. Em suspeita de exposição, rotacionar o segredo no Core. **Não apagar**
   `promotion_logs`, `executions` ou a trilha de auditoria.

## 10. Assinaturas

| Papel | Nome | Data | Decisão |
|---|---|---|---|
| Admin ERL | | | |
| Responsável pelo Core | | | |
| Responsável pelo CLASSIXMAIL | | | |
| Segurança / dados | | | |

## 11. Pendências conhecidas e fora de escopo

- OAuth Gmail/Outlook ainda não implementado; esta fatia usa IMAP com senha
  provisionada no Core.
- Sem `STARTTLS`: TLS direto na 993 ou texto claro apenas em loopback de
  desenvolvimento.
- Apenas a caixa configurada (padrão `INBOX`); não há varredura de todas as
  pastas.
- Uma conta tem um dono; contas legadas sem `owner_user_id` permanecem
  inacessíveis até intervenção administrativa segura.
- Publicação de `email.event_ingest` e de qualquer capacidade de IA/pagamento é
  decisão separada.
