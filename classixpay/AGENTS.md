# AGENTS — APLICOM CLASSIXPAY

Instruções específicas deste aplicativo. As regras comuns do ecossistema ficam no
`AGENTS.md` da raiz; as ordens operacionais do usuário ficam fora do repositório.

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM CLASSIXPAY |
| Código | `APLICOM_CLASSIXPAY` |
| Categoria | Serviços CLASSIX — organização de pagamentos |
| Natureza | Aplicativo; não é orquestrador |
| Backend | `classixpay/backend/` (`@aplicom/classixpay-backend`) |
| Frontend | `classixpay/frontend/` (`@aplicom/classixpay-frontend`) |

Banco isolado `aplicom_classixpay`, role `classixpay_app` sem `BYPASSRLS` e
tabela de controle `classixpay_schema_migrations`.

## 2. Fronteira

- **Neste backend:** cobranças, assinaturas e eventos, reembolsos, extratos,
  conciliação e revisões, disputas, notificações e preferência visual.
- **No APLICOM Core:** identidade/JWKS, token, autorização de capacidade,
  idempotência, auditoria, medição, quota e o único envio executável (`email.send`).
- **No APLICOM Vision:** somente tokens/classes/CSS, grid, shell e regras de
  conformidade visual.
- **Neste frontend:** telas, eventos e apresentação do que a API devolve.

Proibido: PAN, CVV, token de gateway ou segredo em qualquer arquivo, log ou
navegador; campo de cartão aceito por schema; chamada direta a gateway; tratar
retorno do navegador como confirmação de pagamento; rota de webhook ou evento
simulado; acesso ao banco do Core.

## 3. Regras de domínio que não mudam sem decisão

- `payment.charge`, `payment.refund` e `payment.webhook_ingest` estão **a
  homologar** (D17). A única porta é `backend/src/core/capacidades.ts`:
  `exigirHomologacao()` sempre lança `403 CAPABILITY_NOT_PUBLISHED`, mesmo que o
  catálogo universal passe a dizer que a capacidade é executável. É usada nas
  rotas `/charges/:id/authorize` e `/refunds/:id/authorize` (`routes.ts:160,224`).
  Não chamar o Core, não gravar `executions`, não marcar cobrança como paga e
  **não remover este gate local** sem decisão de homologação documentada.
- Cobranças e reembolsos nascem `pending_homologacao`. Não existe `/webhooks`:
  confirmação de pagamento depende de capacidade homologada (`routes.ts:286-287`).
- Chave de idempotência determinística: `classixpay-<orderReference>-charge`
  (`domain/charges.ts:17`); avisos usam `classixpay-<chargeId>-notify`
  (`domain/notifications.ts:17`).
- Reembolso acima do valor da cobrança é recusado antes de qualquer chamada
  (`domain/refunds.ts:24`). Assinaturas registram pausa, cancelamento e
  renovação como eventos internos. Extratos são deduplicados por identificador
  externo; divergência vira revisão de conciliação **sem alterar status**.
- O único envio real é `email.send` via `/api/v1/services/execute` do Core —
  demo determinística (echo), não e-mail real. Registrar `execution_id`,
  `trace_id` e versão do conector devolvidos pelo Core; nunca expor erro bruto
  de fornecedor.
- Tenant vem do token validado, nunca do corpo. Toda tabela de tenant tem
  `tenant_id`, RLS `ENABLE` + `FORCE`, política fail-closed e `GRANT` à role
  `classixpay_app`; contexto por `set_config('app.current_tenant', $2, true)` na
  transação.
- `subscription_events`, `reconciliation_reviews` e `notifications` são
  append-only por trigger (`fn_classixpay_immutable()`, `0000_init.sql:132-150`).
- Preferência do COLOR STUDIO fica neste app, com RLS por tenant; resolução
  `aplicativo > empresa > usuário > padrão oficial`. Corpo nunca informa tenant,
  aplicativo ou sujeito.

## 4. Validação

```powershell
# backend
cd 'D:\Aplicom\Aplicom ERL\classixpay\backend'
npm run build
npm test        # E2E: exige Core real, DB do Core e DB isolado do app com migrações

# frontend
cd 'D:\Aplicom\Aplicom ERL\classixpay\frontend'
npm run validar          # padrão APLICOM_V1
npm run typecheck
npm run build
npx vitest run tests/unit
```

O E2E do backend usa JWKS via HTTP na porta `55441`, banco do Core em `55432` e
banco do CLASSIXPAY separado; o do frontend usa Core em `55443` e backend em
`55444`. Rotinas de limpeza truncam tabelas: nunca apontar a suíte para
produção.

## 5. Arquivos de verdade

- `SPEC.md` — RF-PAY-001..008 e CA-PAY-001..006; capacidades e estado da fatia.
- `backend/README.md` — endpoints, banco, RLS, COLOR STUDIO e bloqueio D17.
- `frontend/README.md` — fronteira, aviso de homologação, telas e execução.
- `.env.example` — somente nomes de variáveis; valores ficam fora do repo.
