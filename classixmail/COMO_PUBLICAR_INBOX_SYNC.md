# Como publicar `email.inbox_sync`

Publicar exige **dois portões independentes**. Um não substitui o outro:

| Portão | Onde | Efeito |
|---|---|---|
| 1. Catálogo executável | banco do Core (role `aplicom_operator`) | o Core deixa de responder `403 CAPABILITY_NOT_PUBLISHED` |
| 2. Catálogo universal | código `aplicom/src/motor/capacidades.ts` + deploy | o aplicativo passa a tratar a capacidade como disponível |

Ordem recomendada: **Core primeiro, aplicativo depois**. Se o aplicativo vier
antes, ele mostra a capacidade como disponível e o Core ainda responde `403` —
não há perda de dados, mas é um estado confuso e desnecessário.

Não existe endpoint nem CLI de promoção no código atual. O script
[`scripts/publicar_inbox_sync.sql`](./scripts/publicar_inbox_sync.sql) é a
publicação do portão 1, executada pela role administrativa.

---

## 1. Antes de rodar

Preencha no topo do script:

| Variável | O que é |
|---|---|
| `v_tenant_slug` | slug do tenant piloto aprovado |
| `v_app_code` | `APLICOM_CLASSIXMAIL` |
| `v_operator` | UUID do responsável administrativo da ERL |
| `v_plan_code` | plano comercial aprovado (ex.: `basico`) |
| `v_included_limit` | chamadas incluídas na janela de cota |
| `v_cost_internal` | custo interno, **centavos inteiros** |
| `v_charge_allocated` | valor alocado, **centavos inteiros** |
| `v_justificativa` | decisão registrada; não pode ser vazia |

O script **falha fechado** se: tenant/app/plano não existirem ou estiverem
inativos; o app não estiver habilitado no tenant; a capacidade estiver
`suspended`; o conector tiver tipo/auth divergente; a versão `1.0.0` já existir
com outro checksum; já houver oferta com valores diferentes.

`service_plans` exige inteiros (`included_limit`, `cost_internal_cents`,
`charge_allocated_cents`). O “custo ausente permanece `null`” vale para o que o
Core **informa** na resposta/relatório; a oferta comercial precisa de valores
decididos pela ERL — o script não inventa nenhum.

## 2. Portão 1 — catálogo do Core

Use a conexão administrativa (`DATABASE_ADMIN_URL`, role `aplicom_operator`).
A role de runtime (`aplicom_app`) não escreve catálogo global (D19).

### Ensaio (não grava)

```powershell
$env:DATABASE_ADMIN_URL = 'postgres://aplicom_operator:...@host:5432/aplicom'
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' $env:DATABASE_ADMIN_URL `
  -v ON_ERROR_STOP=1 `
  -c "SET client_encoding='UTF8'; BEGIN;" `
  -f classixmail/scripts/publicar_inbox_sync.sql `
  -c "ROLLBACK;"
```

Saída esperada: `DO` seguido de `ROLLBACK`, com o `NOTICE` de publicação.

### Publicação real

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' $env:DATABASE_ADMIN_URL `
  -v ON_ERROR_STOP=1 -f classixmail/scripts/publicar_inbox_sync.sql
```

O bloco `DO` é atômico: ou publica tudo, ou não altera nada.

### O que ele faz

1. valida tenant, app, vínculo `app_tenants` e plano;
2. garante `service_functions.inbox_sync`;
3. cria/verifica `capabilities.email.inbox_sync`;
4. cria/verifica `connectors.imap_readonly` (`internal`, `none`, `active`);
5. cria/verifica `connector_versions` `1.0.0` com manifesto e checksum;
6. cria **uma** `connector_operations.read_inbox` com o contrato do conector
   (timeout `15000`, retry `{attempts:1, backoffMs:0}`, idempotência obrigatória);
7. cria/valida `service_plans` com os valores aprovados;
8. garante `app_capabilities`, `service_permissions` e `tenant_integrations`;
9. marca a capacidade como `published` e grava `promotion_logs`.

`quota_counters` não precisa ser semeado: `consumirQuota()` cria a janela no
primeiro uso.

## 3. Conferir o catálogo

```sql
SELECT cap.code, cap.status AS capability,
       con.code AS connector, con.status AS connector_status,
       ver.version, ver.status AS version_status,
       op.code AS operation, op.timeout_ms, op.idempotency_required,
       pl.code AS plan, sp.included_limit,
       sp.cost_internal_cents, sp.charge_allocated_cents,
       ac.status AS app_capability,
       perm.granted_at AS permission_granted,
       ti.status AS integration
  FROM capabilities cap
  JOIN connectors con ON con.code = 'imap_readonly' AND con.deleted_at IS NULL
  JOIN connector_versions ver
    ON ver.connector_id = con.id AND ver.version = '1.0.0'
  JOIN connector_operations op
    ON op.connector_version_id = ver.id
   AND op.capability_id = cap.id AND op.deleted_at IS NULL
  LEFT JOIN service_plans sp
    ON sp.capability_id = cap.id AND sp.deleted_at IS NULL
  LEFT JOIN plans pl ON pl.id = sp.plan_id
  LEFT JOIN app_capabilities ac
    ON ac.capability_id = cap.id
   AND ac.app_id = (SELECT id FROM apps WHERE code = 'APLICOM_CLASSIXMAIL')
  LEFT JOIN service_permissions perm
    ON perm.capability_id = cap.id
   AND perm.app_id = (SELECT id FROM apps WHERE code = 'APLICOM_CLASSIXMAIL')
   AND perm.revoked_at IS NULL AND perm.deleted_at IS NULL
  LEFT JOIN tenant_integrations ti
    ON ti.connector_version_id = ver.id
   AND ti.status = 'active' AND ti.deleted_at IS NULL
 WHERE cap.code = 'email.inbox_sync' AND cap.deleted_at IS NULL;
```

Esperado: uma linha, `capability=published`, `version_status=published`,
`connector_status=active`, `operation=read_inbox`, `timeout_ms=15000`,
`integration=active` e `permission_granted` preenchido.

```sql
SELECT from_state, to_state, promoted_by, homologated_at, justification
  FROM promotion_logs
 WHERE capability_id = (SELECT id FROM capabilities WHERE code = 'email.inbox_sync')
 ORDER BY homologated_at DESC;
```

## 4. Portão 2 — catálogo universal (código)

Depois do Core publicado:

1. `aplicom/src/motor/capacidades.ts` → `email.inbox_sync` com
   `status: 'implementada'` e `documentacaoOficial: true`.
2. `aplicom/tests/motor.test.ts` → os dois pontos que hoje exigem
   `capacidadeExecutavel('email.inbox_sync') === false` passam a `true`.
3. Rodar `vitest` e `tsc --noEmit` em `aplicom` e publicar o build.

O CLASSIXMAIL **não** tem gate local para reativar: a autorização é do Core/PDP,
e `classixmail/backend/tests/unit/retencao.test.ts` falha se o middleware voltar
a chamar `exigirHomologacao`.

## 5. Validar depois da publicação

Seguir a seção 8 do
[checklist](./CHECKLIST_HOMOLOGACAO_INBOX_SYNC.md). Mínimo:

- `POST /api/v1/classixmail/email-accounts/:id/sync` como dono devolve
  `execution_id`, `trace_id`, `status='completed'`, `uidValidity` e `lastUid`;
- repetir não duplica mensagem, anexo nem etiqueta;
- leitor autorizado lê/classifica, mas não sincroniza;
- `.eml` continua `message/rfc822`, byte a byte;
- contrato OpenAPI do Core inalterado.

## 6. Rollback

```sql
BEGIN;
UPDATE capabilities SET status = 'suspended'
 WHERE code = 'email.inbox_sync' AND deleted_at IS NULL;

UPDATE service_permissions SET revoked_at = now()
 WHERE capability_id = (SELECT id FROM capabilities WHERE code = 'email.inbox_sync')
   AND revoked_at IS NULL;

UPDATE tenant_integrations
   SET status = 'suspended', suspended_at = now()
 WHERE connector_version_id IN (
   SELECT ver.id FROM connector_versions ver
     JOIN connectors con ON con.id = ver.connector_id
    WHERE con.code = 'imap_readonly' AND ver.version = '1.0.0'
 )
   AND status = 'active';

UPDATE connectors SET status = 'suspended'
 WHERE code = 'imap_readonly' AND deleted_at IS NULL;
COMMIT;
```

Depois, reverter o catálogo universal para `a_homologar` e reimplantar. Não
apagar `promotion_logs`, `executions` nem `service_usage`.

## 7. Evidência de ensaio

O script foi ensaiado no cluster de teste `127.0.0.1:55432` (banco `aplicom`),
sempre com `BEGIN … ROLLBACK`:

- bloco compila e falha fechado quando o tenant não existe;
- caminho de reconciliação (capacidade já publicada) executa `DO` e `ROLLBACK`;
- caminho de criação da versão/operação executa `DO` e `ROLLBACK`.

Anexar a saída desses ensaios e a execução real à decisão em `promotion_logs`.
