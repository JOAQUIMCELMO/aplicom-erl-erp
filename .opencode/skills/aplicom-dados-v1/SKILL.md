---
name: Padrão de dados APLICOM_DADOS_V1
description: Criar, revisar e validar tabelas, RLS e migrações no padrão APLICOM_DADOS_V1, usando o validador aplicom-back-validar. Use ao adicionar ou alterar esquema, migração, política de tenant ou outbox em qualquer app do ecossistema.
---

Cria e audita esquema de dados. O padrão é publicado pelo `aplicom-back/`; ele não contém
tabela de domínio de aplicativo.

## 1. Onde está a verdade

| Fonte | Papel |
|---|---|
| `aplicom-back/padrao/padrao.json` | Regras executáveis pelo validador |
| `aplicom-back/padrao/modelo.tabela.v1.sql` | Modelo canônico de tabela |
| `aplicom-back/SPEC.md` §4 | DB-001 a DB-012 em prosa |
| `aplicom-back/bin/validar.js` | Implementação da checagem |

Regras detalhadas: `references/db-001-a-012.md`.

## 2. Modelo de tabela

Copie o padrão, não o arquivo:

```sql
CREATE TABLE <t> (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['<t>'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY p_tenant ON %I
      USING (tenant_id = current_setting('app.current_tenant', true)::uuid)
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true)::uuid)
    $p$, t);
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON <t> TO <app>_app;
```

O bloco `FOREACH ... ARRAY[...]` não é estilo: **é como o validador descobre quais tabelas
estão sob RLS**. Tabela criada fora desse array não tem o `tenant_id` verificado.

## 3. Rodar o validador

```powershell
cd 'D:\Aplicom\Aplicom ERL'
node aplicom-back/bin/validar.js <diretório-com-sql>
```

- Varre `.sql` recursivamente e ignora `node_modules`, `dist` e `.git`.
- Alvo típico: o diretório de migrações do app (ex.: `<app>/backend/drizzle`).
- `npm run validar` dentro de `aplicom-back` valida apenas `padrao/`.

### Como ler a saída

| Situação | Saída | Exit code |
|---|---|---|
| `DENTRO DO PADRÃO` | `0` violações e `0` não verificáveis | `0` |
| `FORA DO PADRÃO` com violações | violações listadas | `1` |
| `FORA DO PADRÃO` sem violações | `não verificável: nenhum arquivo .sql` | **`0`** |

**Pegadinha real:** diretório vazio ou sem `CREATE TABLE` imprime `FORA DO PADRÃO` e **sai com
`0`**. Script ou CI que só olha o exit code trata isso como sucesso. Sempre leia a linha final e
a lista de `não verificável`.

Exemplo observado em `rcafacil/backend/drizzle` (10/12/2026):

```text
[back] evidência: 3 arquivo(s) · 9 tabela(s) · 5 recomendação(ões)
[back] DENTRO DO PADRÃO.
```


O que ele checa, de fato:

- tabela listada no bloco RLS declara `tenant_id uuid`;
- `created_at` temporal `NOT NULL` (ou alias de tabela universal);
- `updated_at` é **recomendação**, aceitável em tabela append-only;
- exige as cinco strings de RLS: `ENABLE`, `FORCE`, `current_setting('app.current_tenant', true)::uuid`, `USING`, `WITH CHECK`;
- proíbe `DISABLE ROW LEVEL SECURITY` e `BYPASSRLS`.

Comentários e literais são removidos antes da checagem de proibição — `BYPASSRLS` citado em
comentário não viola; em migração executável, sim.

Exceções previstas no padrão: tabelas globais de catálogo (`apps`, `capabilities`, `plans`) não
têm `tenant_id`; `tenants` usa `id`; `revoked_jti` usa `revoked_at`; `webhook_events` usa `received_at`.

## 4. Migrações

- Imutáveis após aplicação. Corrija com uma **nova** migração numerada, nunca editando a antiga.
- Ordem numérica, execução em transação.
- Antes de rodar a suíte E2E, aplique as migrações com `npm run db:migrate` e a URL de administração do app. As suítes **não** aplicam migração.
- Se o padrão de `email_outbox` mudar, aplique nos **11 bancos de aplicativo implementados e no banco do serviço AIDIA** (12 bancos que usam o padrão), não só no que você está mexendo. APLICOM CLINIC é o 12º app do catálogo, mas ainda não tem banco observado.

## 5. Outbox

`email_outbox` por app, com RLS `ENABLE`/`FORCE`, policy `p_tenant`, `GRANT` só à role de runtime
e índice único em `(tenant_id, idempotency_key)`. O evento é gravado como `pendente` **antes** da
publicação e atualizado para `publicado` ou `falhou` no mesmo request. Falha do Core propaga o erro
sem alterar o estado de negócio.

## 6. Proibido

- Tabela de domínio de app dentro de `aplicom-back/`.
- Segredo em claro no banco; guarde referência, o valor fica no cofre do Core.
- Role de runtime com `BYPASSRLS`.
- `tenant_id` informado manualmente pelo app; o contexto vem do token validado pelo Core.
- Repositório que confia só na RLS: filtre por tenant também na consulta (DB-005).

## 7. Evidência

Cole a saída do validador com alvo, número de arquivos, número de tabelas e contagem de
violações/recomendações. "Validei" sem essa saída é `DECLARADO`, não `VERIFICADO`.
