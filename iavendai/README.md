# APLICOM IAVENDAI

- **Nome oficial:** APLICOM IAVENDAI
- **Família:** Gestão empresarial
- **Finalidade:** ERP empresarial
- **Código de aplicativo:** `APLICOM_IAVENDAI`
- **Repositório:** `iavendai/`
- **Pacotes:** `@aplicom/iavendai-backend` e `@aplicom/iavendai-frontend`

Especificação completa: [`SPEC.md`](./SPEC.md).

Este aplicativo é externo ao APLICOM Core. Regras de contabilidade, inventário e
fechamento ficam em `backend/`; a interface consome apenas `@aplicom/vision`;
capacidades universais passam pelo Core via `@aplicom/base`. Nenhum fornecedor é
acessado diretamente e nenhuma credencial existe no navegador.

## Domínio implementado

- Empresas, filiais, centros de custo e departamentos por `tenant_id`, com
  hierarquias e códigos únicos.
- Plano de contas hierárquico com reclassificação append-only e vigência: o
  código antigo nunca é sobrescrito.
- Lançamentos com débito igual a crédito gravados em uma única transação; linhas
  append-only e estorno por lançamento compensatório, nunca `UPDATE`/`DELETE`.
- Inventário por item e local com movimentações append-only, saldo sob
  `FOR UPDATE` e proibição de saldo negativo.
- Linhas de extrato registradas explicitamente no backend e conciliação com
  divergência para revisão humana. O vínculo com CLASSIXPAY é apenas
  metadado/capacidade via Core, sem importar código de outro aplicativo.
- Períodos com data de corte que bloqueia lançamento retroativo; balanço, DRE e
  fluxo de caixa derivados somente dos lançamentos do tenant.
- Aviso de fechamento exclusivamente por `email.send` (demo determinística do
  Core), com chave idempotente e `execution_id`/`trace_id` registrados.

## Homologação (fail-closed)

`fiscal.document_process` e `payment.charge` continuam **a homologar**: as rotas
correspondentes devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo,
sem chamar o Core, sem gravar `executions` e sem alterar status — inclusive com
campos falsos de credencial no payload. Nenhum documento fiscal é emitido,
nenhuma cobrança é realizada, nenhum extrato é buscado em fornecedor e nenhuma
credencial fiscal ou bancária existe no aplicativo.

## Execução

Cluster PostgreSQL isolado na porta `55432`. Banco `aplicom_iavendai`, role
`iavendai_app` sem `BYPASSRLS` e tabela `iavendai_schema_migrations`. Portas de
teste: Core `55461`/`55463`, backend `55464`; o backend de testes E2E usa a
porta `3008`.

```powershell
# backend
cd iavendai\backend
npm install
npm run db:bootstrap
npm run db:migrate
npm run build
npm test

# frontend
cd iavendai\frontend
npm install
npm run validar
npm run typecheck
npm run build
npm test
```

As suítes truncam tabelas e usam apenas o cluster isolado. **Nunca** aponte para
produção. Detalhes completos em [`../GUIA_EXECUCAO.md`](../GUIA_EXECUCAO.md).
