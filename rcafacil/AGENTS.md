# AGENTS — APLICOM RCAFácil

Instruções específicas deste aplicativo. As regras comuns do ecossistema ficam no
`AGENTS.md` da raiz; as ordens operacionais do usuário ficam fora do repositório.

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM RCAFácil |
| Código | `APLICOM_RCAFACIL` |
| Categoria | Gestão comercial — CRM e força de vendas |
| Natureza | Aplicativo; não é orquestrador |
| Backend | `rcafacil/backend/` (`@aplicom/rcafacil-backend`) |
| Frontend | `rcafacil/frontend/` (`@aplicom/rcafacil-frontend`) |

Aliases **somente de migração**: `APLICOM_RCA`, `rca/`, banco `aplicom_rca`, role
`rca_app`, tabela `rca_schema_migrations`, credencial `rca.empresa-a`. Nomes
canônicos: `APLICOM RCAFácil`, `APLICOM_RCAFACIL`, `rcafacil/`.

## 2. Fronteira

- **Neste backend:** contatos, oportunidades, etapas e histórico, atividades,
  propostas com aprovação interna, metas, comissões e previsão.
- **No APLICOM Core:** identidade, token/JWKS, MFA, capacidade, e-mail, segredos,
  auditoria e medição.
- **No APLICOM Vision:** somente tokens/classes/CSS, grid, shell e regras de
  conformidade visual.
- **Neste frontend:** telas, eventos e apresentação do que a API devolve.

Proibido: regra de negócio no Core/Vision; fornecedor de e-mail, chave de API,
`client_secret`, endereço de provedor ou segredo no navegador; acesso direto ao
banco do Core; capacidade “a homologar” tratada como real.

## 3. Regras de domínio que não mudam sem decisão

- `tenant_id` nunca vem do corpo: é derivado do token validado. Toda tabela de
  tenant tem `tenant_id`, RLS `ENABLE` + `FORCE` e política fail-closed com
  `set_config('app.current_tenant', ..., true)` na transação.
- `stage_history` e `commissions` são append-only por trigger.
- Proposta sem aprovação interna não entra em comissão nem é enviada.
- Envio de proposta chama `email.send` no Core; chave de idempotência
  determinística; resposta devolve `execution_id` e `trace_id`. O conector é
  demo determinístico (echo) — não apresentar como e-mail real.
- Deduplicação de contato é por e-mail dentro do tenant.
- Preferência visual do COLOR STUDIO é persistida neste app, com RLS por tenant;
  resolução: aplicativo > empresa > usuário > padrão oficial.

## 4. Validação

```powershell
# backend
cd 'D:\Aplicom\Aplicom ERL\rcafacil\backend'
npm run build
npm test                 # E2E exige Core real, bancos isolados e migrações

# frontend
cd 'D:\Aplicom\Aplicom ERL\rcafacil\frontend'
npm run validar          # padrão APLICOM_V1
npm run typecheck
npm run build
npm test
```

E2E usa cluster isolado (Core `55433`, frontend `55435`, backend `55436`, banco
`55432`) e rotinas de limpeza que truncam tabelas. Nunca apontar a suíte para
produção.

## 5. Arquivos de verdade

- `SPEC.md` — requisitos RF-RCAFACIL-001..008 e critérios CA-001..006.
- `backend/README.md` — endpoints, banco, COLOR STUDIO, envio de e-mail.
- `frontend/README.md` — fronteira, padrão visual, telas e execução.
- `.env.example` — somente nomes de variáveis; valores ficam fora do repo.
