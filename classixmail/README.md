# APLICOM CLASSIXMAIL

- **Nome oficial:** APLICOM CLASSIXMAIL
- **Família:** Serviços CLASSIX
- **Finalidade:** Arquivar, organizar e classificar e-mails de várias contas
- **Código de aplicativo:** `APLICOM_CLASSIXMAIL`
- **Repositório:** `classixmail/`

Especificação completa: [`SPEC.md`](./SPEC.md).
Pedido de homologação da leitura de contas: [`DOSSIE_HOMOLOGACAO_INBOX_SYNC.md`](./DOSSIE_HOMOLOGACAO_INBOX_SYNC.md).

O CLASSIXMAIL **não envia e não recebe e-mail**. Ele conecta contas, guarda uma
cópia fiel da mensagem original (`.eml`) e classifica o acervo por fábrica,
pessoa ou `Diversos`, com uma etiqueta curta, social e editável.

A credencial da conta fica somente no `secret-provider.ts` do APLICOM Core. O
aplicativo guarda apenas `secret_ref`; nenhum fornecedor é acessado diretamente
e nenhum segredo existe no frontend.

## Estrutura

| Diretório | Conteúdo |
|---|---|
| `backend/` | Arquivo de mensagens, contas, etiquetas, classificações, anexos e RLS por tenant |
| `frontend/` | Interface com login/MFA pelo Core e somente componentes do APLICOM Vision |

## Fase 1 implementada

- Contas conectadas com provedor, nome social da origem e `secret_ref`.
- Cópia fiel em `archived_messages`, imutável, com SHA-256, cabeçalhos e anexos.
- Classificações `fabrica`, `pessoa` e fallback reservado `Diversos`.
- Etiqueta única de 2 a 24 caracteres, com ajuste manual sem alterar o `.eml`.
- Filtros por conta, origem, etiqueta, período e texto.
- `POST /email-accounts/:id/sync` responde `403 CAPABILITY_NOT_PUBLISHED` antes
  de autenticação, corpo, Core ou banco.
- RLS `ENABLE` + `FORCE`, policy `p_tenant` e `GRANT` à role `classixmail_app`.

A interface do arquivador e a remoção física do legado de campanhas são as
etapas seguintes. O legado existente não deve receber novos usos.

## Backend

Variáveis em `backend/.env.example`. Banco isolado `aplicom_classixmail`, role
`classixmail_app` sem `BYPASSRLS` e tabela de controle
`classixmail_schema_migrations`.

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
