# APLICOM CLASSIXPAY

- **Nome oficial:** APLICOM CLASSIXPAY
- **Família:** Serviços CLASSIX
- **Finalidade:** Organização de pagamentos
- **Código de aplicativo:** `APLICOM_CLASSIXPAY`
- **Repositório:** `classixpay/`

Especificação completa: [`SPEC.md`](./SPEC.md).

Este é um **aplicativo**. Não confundir com `aplicom-vision/`, que contém somente
design e layout. Regras de cobrança, assinatura, reembolso, conciliação e disputa
ficam em `backend/`; o contato com o fornecedor de pagamento é capacidade do
APLICOM Core. Nenhum dado de cartão (PAN, CVV ou token) ou segredo de gateway
existe neste repositório ou no frontend.

## Fail-closed por homologação

`payment.charge` e `payment.refund` constam no catálogo universal como
`a_homologar`; `payment.webhook_ingest` não consta no catálogo universal. O
backend bloqueia as três localmente (fail-closed, D17) e recusa autorização com
`403 CAPABILITY_NOT_PUBLISHED` **sem chamar o Core, sem gravar `executions` e sem
marcar cobrança como paga**. Não existe rota de webhook nem evento de pagamento
simulado. A única capacidade executada de fato é `email.send`, usada para avisos
de cobrança pendente (demo determinística do Core, não é envio real).

## Estrutura

| Diretório | Conteúdo |
|---|---|
| `backend/` | Domínio, banco próprio, RLS, JWKS do Core e bloqueio das capacidades a homologar |
| `frontend/` | Telas com APLICOM Vision, login/MFA pelo Core e aviso explícito de homologação |

## Regras de domínio implementadas

- Chave de idempotência determinística por pedido: `classixpay-<orderReference>-charge`.
- Reembolso acima do valor da cobrança é recusado antes de qualquer chamada.
- Assinaturas registram pausa, cancelamento e renovação como eventos internos.
- Extratos são deduplicados por identificador externo; divergências viram revisão,
  sem alterar o status da cobrança.
- Avisos usam `email.send` com idempotência por cobrança e registram
  `execution_id`, `trace_id` e versão do conector devolvidos pelo Core.

## Backend

Variáveis em `backend/.env.example`. Banco `aplicom_classixpay`, role
`classixpay_app` sem `BYPASSRLS` e tabela `classixpay_schema_migrations`.

```bash
cd backend
npm install
npm run db:bootstrap   # uma vez, com CLASSIXPAY_BOOTSTRAP_URL de superusuário
npm run db:migrate
npm run build
npm test
```

## Frontend

Variáveis públicas em `frontend/.env.example`: `VITE_APLICOM_CORE_URL` e
`VITE_CLASSIXPAY_API_URL`. Nenhuma chave de cliente, senha de gateway ou dado de
cartão aparece no navegador.

```bash
cd frontend
npm install
npm run typecheck
npm run validar    # padrão APLICOM_V1 do APLICOM Vision
npm run build
npm test
```
