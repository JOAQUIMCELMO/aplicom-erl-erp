# APLICOM Back

- **Nome oficial:** APLICOM Back
- **Código:** `APLICOM_BACK`
- **Papel:** componente de dados da Base (6 Base)
- **Repositório:** `aplicom-back/`
- **Padrão publicado:** `APLICOM_DADOS_V1`

Especificação completa: [`SPEC.md`](./SPEC.md).

## O que é

O APLICOM Back organiza os **dados universais** do ecossistema: convenções de
esquema, modelo de migração, padrão de repositório, isolamento por tenant e RLS.
Ele não é aplicação filha, não atende público e não contém regra de negócio.

Cada aplicativo consome fatias universais da base e mantém suas particularidades
em **backend próprio** — o segundo backend — com banco próprio. É nesse backend
que vivem, por exemplo, as representadas/prepostos/tabelas do RCAFácil ou os contatos
e conversas do CONVENS. O Back publica o padrão; ele não cria tabelas de domínio
dos apps.

## Fronteira

| Fica no APLICOM Back | Não fica no APLICOM Back |
|---|---|
| Colunas universais (`tenant_id`, `created_at`, `updated_at`) | Tabelas de representadas, oportunidades, conversas etc. |
| Modelo de RLS fail-closed e `app.current_tenant` | Regras de comissão, atendimento ou catálogo conversacional |
| Distinção entre tabela de tenant e tabela global do catálogo | Dados de tenant ou segredos em claro |
| Convenção de migrações numeradas e imutáveis | Credenciais de fornecedores |
| Padrão de repositório por agregado | Integrações com WhatsApp, e-mail ou pagamento |
| Regras DB-001 a DB-012 | Tabelas de domínio dos aplicativos |

O contexto do tenant é definido pelo **APLICOM Core** a partir do token
validado. O Back apenas padroniza como o banco o consome. Tabelas globais do
catálogo universal (como `apps`, `capabilities` e `plans`) não declaram
`tenant_id`; tabelas sob RLS declaram. `timestamp with time zone` é aceito como
equivalente a `timestamptz`. Para duas tabelas universais do Core há aliases de
carimbo de criação declarados no padrão: `revoked_jti.revoked_at` e
`webhook_events.received_at`.

## Validador

```powershell
cd 'D:\Aplicom\Aplicom ERL\aplicom-back'
npm test                       # 6 testes do padrão, sem dependências externas
npm run validar                # confere o modelo publicado em padrao/
node bin/validar.js ..\aplicom-core\drizzle
node bin/validar.js ..\rcafacil\backend\drizzle
node bin/validar.js ..\classixmail\backend\drizzle
node bin/validar.js ..\classixpay\backend\drizzle
node bin/validar.js ..\classixpresto\backend\drizzle
node bin/validar.js ..\classixquesty\backend\drizzle
node bin/validar.js ..\convens\backend\drizzle
node bin/validar.js ..\entregas\backend\drizzle
node bin/validar.js ..\erly\backend\drizzle
node bin/validar.js ..\iavendai\backend\drizzle
node bin/validar.js ..\oficina\backend\drizzle
node bin/validar.js ..\webnetshop\backend\drizzle
node bin/validar.js ..\aplicom-aidia\backend\drizzle
```

O comando informa arquivos, tabelas, recomendações e violações. Tabela sob RLS
sem `tenant_id`, tabela sem carimbo temporal de criação e RLS fail-closed ausente
reprovam. Diretório sem SQL é marcado como **não verificável**, nunca como
aprovado. O processo encerra com `exit 0` quando conforme e `exit 1` quando há
violação ou quando a pasta não é verificável. `updated_at` ausente em tabela
append-only é recomendação, não violação. Resultado obtido em 26/11/2026: modelo e migrações do Core, do RCAFácil,
do CLASSIXMAIL, do CLASSIXPAY e do CONVENS aprovados sem violações.
