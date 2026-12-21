# APLICOM Back — Especificação do componente de dados da Base

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM Back |
| Código | `APLICOM_BACK` |
| Tipo | Base — `dados` |
| Repositório | `aplicom-back/` |
| Padrão | `APLICOM_DADOS_V1` v1.0.0 |
| Camada | Base (6 Base). Não é aplicação filha. Não consome apps. |

## 2. Responsabilidade

O APLICOM Back publica o padrão universal de dados usado pelo Core e pelos
aplicativos. Ele organiza instruções sobre esquemas, migrações, repositórios e
RLS, mantendo fora de si o domínio de cada app.

**Regras universais publicadas:** DB-001 a DB-012 em
[`padrao/padrao.json`](./padrao/padrao.json).

**Modelo executável:** [`padrao/modelo.tabela.v1.sql`](./padrao/modelo.tabela.v1.sql),
com colunas universais e política `p_tenant` fail-closed.

## 3. Fronteira com aplicativos

- O app consome as fatias universais da base (`@aplicom/base`) e do Core.
- O app implementa suas regras e funções particulares no **backend do app**, com
  banco próprio e RLS por tenant.
- O app pode consumir o padrão do Back para garantir que suas migrações sigam
  `APLICOM_DADOS_V1`; nunca importa código de outro app.
- O Back não conhece `APLICOM_RCAFACIL`, `APLICOM_CONVENS` nem qualquer outro domínio.
  Nomes de apps aparecem apenas como metadado na base.

## 4. Regras DB-001 a DB-012

| ID | Regra |
|---|---|
| DB-001 | Toda tabela listada na política RLS declara `tenant_id uuid` (ou `id` na tabela `tenants`). Tabelas globais do catálogo não têm tenant. |
| DB-002 | Toda tabela registra carimbo temporal de criação em `created_at` ou alias declarado; tabelas mutáveis registram `updated_at`. `timestamp with time zone` equivale a `timestamptz`. |
| DB-003 | Toda tabela de tenant habilita e força RLS, com `USING` e `WITH CHECK` sobre `current_setting('app.current_tenant', true)::uuid`. |
| DB-004 | O contexto do tenant vem do token validado pelo Core; app não informa `tenant_id` manualmente. |
| DB-005 | Repositórios filtram por tenant mesmo com RLS ativo. |
| DB-006 | Migrações são imutáveis após aplicação, numeradas em ordem e executadas em transação. |
| DB-007 | Repositórios são organizados por agregado; regras universais vêm da base e do Core. |
| DB-008 | Cada app mantém seu segundo backend e banco próprio; o Back não cria tabelas de domínio. |
| DB-009 | Banco guarda referência a segredo; valor fica no cofre do Core. |
| DB-010 | Idempotência e outbox seguem os contratos da base e a execução do Core. |
| DB-011 | Tabela com dado pessoal prevê retenção e anonimização; a regra específica fica no app. |
| DB-012 | Nenhuma role de runtime usa `DISABLE ROW LEVEL SECURITY` ou `BYPASSRLS`. |

## 5. Validação

`node bin/validar.js <diretório>` verifica as regras verificáveis por SQL. O
relatório distingue violações, recomendações e não verificáveis. Ausência de
evidência nunca é aprovação. O processo encerra com `exit 0` quando conforme e
`exit 1` quando há violação ou quando a pasta não é verificável. O validador
não substitui testes de integração com PostgreSQL nem a auditoria do Core.
