# APLICOM CLASSIXPRESTO

- **Nome oficial:** APLICOM CLASSIXPRESTO
- **Família:** Serviços CLASSIX
- **Finalidade:** Gestão de despesas
- **Código de aplicativo:** `APLICOM_CLASSIXPRESTO`
- **Repositório:** `classixpresto/`

Especificação completa: [`SPEC.md`](./SPEC.md).

Este é um **aplicativo**. Não confundir com `aplicom-vision/`, que contém somente
design e layout. Solicitações, alçadas, adiantamentos, fechamento e lotes contábeis
ficam em `backend/`; avisos e autorizações de capacidade passam pelo APLICOM Core.
Nenhuma API de nota fiscal ou banco é acessada diretamente e nenhuma credencial
existe no frontend.

## Fail-closed por homologação

`fiscal.document_process` e `payment.refund` estão **a homologar** (D17). O backend
usa `capacidadeExecutavel()` da base e recusa `process-document` e `reimburse` com
`403 CAPABILITY_NOT_PUBLISHED` **sem chamar o Core, sem gravar `executions`, sem
validar corpo e sem alterar o status da despesa**. Não existe webhook nem credencial
de provedor fiscal ou bancário. A única capacidade executada de fato é
`email.send`, usada para avisos de aprovação e rejeição (demo determinística do
Core, não é envio real).

## Estrutura

| Diretório | Conteúdo |
|---|---|
| `backend/` | Domínio, banco próprio, RLS, JWKS do Core e bloqueio das capacidades a homologar |
| `frontend/` | Telas com APLICOM Vision, login/MFA pelo Core e aviso de homologação |

## Regras de domínio implementadas

- Cada despesa é vinculada ao tenant do token e exige política de categoria e
  centro de custo; chave de comprovante repetida no tenant é recusada.
- Valor até a alçada automática é aprovado pela política; acima dela, exige o
  aprovador correspondente à faixa, com parecer registrado.
- Aprovação e rejeição registram `execution_id`, `trace_id` e versão do conector
  devolvidos pelo Core, com idempotência por despesa e ator.
- Adiantamento tem saldo por colaborador; a baixa só ocorre em despesa aprovada e
  saldo insuficiente não altera o saldo.
- Período encerrado bloqueia despesa retroativa; a reabertura exige justificativa.
- Lote contábil agrega somente despesas aprovadas do período e do tenant.
- Eventos são append-only e nenhuma capacidade a homologar é chamada.

## Backend

Variáveis em `backend/.env.example`. Banco `aplicom_classixpresto`, role
`classixpresto_app` sem `BYPASSRLS` e tabela `classixpresto_schema_migrations`.

```bash
cd backend
npm install
npm run db:bootstrap   # uma vez, com CLASSIXPRESTO_BOOTSTRAP_URL de superusuário
npm run db:migrate
npm run build
npm test
```

## Frontend

Variáveis públicas em `frontend/.env.example`: `VITE_APLICOM_CORE_URL` e
`VITE_CLASSIXPRESTO_API_URL`. Nenhuma chave de cliente ou credencial de provedor
aparece no navegador.

```bash
cd frontend
npm install
npm run typecheck
npm run validar    # padrão APLICOM_V1 do APLICOM Vision
npm run build
npm test
```
