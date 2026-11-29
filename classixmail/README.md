# APLICOM CLASSIXMAIL

- **Nome oficial:** APLICOM CLASSIXMAIL
- **Família:** Serviços CLASSIX
- **Finalidade:** Gestão de e-mails
- **Código de aplicativo:** `APLICOM_CLASSIXMAIL`
- **Repositório:** `classixmail/`

Especificação completa: [`SPEC.md`](./SPEC.md).

Este é um **aplicativo**. Não confundir com `aplicom-vision/`, que contém somente
design e layout. As regras de caixa, domínio, template e campanha ficam em
`backend/`; o envio efetivo é a capacidade universal `email.send` do APLICOM Core.
Nenhum fornecedor é acessado diretamente e nenhuma credencial existe no frontend.

## Estrutura

| Diretório | Conteúdo |
|---|---|
| `backend/` | Segundo backend: domínio, banco próprio, RLS, rotas e integração com o Core |
| `frontend/` | Interface com login/MFA pelo Core e somente componentes do APLICOM Vision |

## Regras de domínio implementadas

- Domínio precisa de verificação interna (`actor` + `evidence`) antes de liberar envio.
- Template precisa estar aprovado antes de entrar em campanha.
- Destinatário com `opt_out` ativo é excluído do lote.
- Chave de idempotência por campanha e destinatário: `classixmail-<campaign_id>-<recipient_id>-send`.
- Cada envio registra `execution_id`, `trace_id` e versão do conector devolvidos pelo Core.
- `email.inbox_sync` e `email.event_ingest` continuam **a homologar**; não há endpoint que simule abertura ou clique.

## Backend

Variáveis em `backend/.env.example`. Banco isolado `aplicom_classixmail`, role
`classixmail_app` sem `BYPASSRLS` e tabela de controle `classixmail_schema_migrations`.

```bash
cd backend
npm install
npm run db:bootstrap   # uma vez, com CLASSIXMAIL_BOOTSTRAP_URL de superusuário
npm run db:migrate
npm run build
npm test
```

## Frontend

Variáveis públicas em `frontend/.env.example`: `VITE_APLICOM_CORE_URL` e
`VITE_CLASSIXMAIL_API_URL`. Nenhuma chave de cliente, senha de provedor ou URL de
fornecedor aparece no navegador.

```bash
cd frontend
npm install
npm run typecheck
npm run validar    # padrão APLICOM_V1 do APLICOM Vision
npm run build
npm test
```
