# APLICOM CLASSIXMAIL

- **Nome oficial:** APLICOM CLASSIXMAIL
- **Família:** Serviços CLASSIX
- **Finalidade:** Arquivar, organizar e classificar e-mails de várias contas
- **Código de aplicativo:** `APLICOM_CLASSIXMAIL`
- **Repositório:** `classixmail/`

Especificação completa: [`SPEC.md`](./SPEC.md).
Pedido de homologação da leitura de contas: [`DOSSIE_HOMOLOGACAO_INBOX_SYNC.md`](./DOSSIE_HOMOLOGACAO_INBOX_SYNC.md).
Checklist operacional da promoção ERL: [`CHECKLIST_HOMOLOGACAO_INBOX_SYNC.md`](./CHECKLIST_HOMOLOGACAO_INBOX_SYNC.md).
Passo a passo de publicação: [`COMO_PUBLICAR_INBOX_SYNC.md`](./COMO_PUBLICAR_INBOX_SYNC.md).

O CLASSIXMAIL **não envia e não recebe e-mail para o usuário**. Ele conecta
contas IMAP em modo somente leitura, guarda uma cópia fiel da mensagem original
(`.eml`) e classifica o acervo da empresa por fábrica, pessoa ou `Diversos`, com
uma etiqueta curta, social e editável.

O acervo pertence à empresa. Cada conta tem um **dono** (`owner_user_id`), que é
o único que pode sincronizar/copiar, e pode ter **leitores autorizados** da mesma
empresa, que apenas consultam e classificam. Quem lê a caixa é o conector
`imap_readonly` do APLICOM Core; o CLASSIXMAIL guarda somente o envelope cifrado
devolvido pelo Core (`v2:<tenant>:…`), nunca a senha em claro, e não expõe esse
envelope na API. Nenhum fornecedor é acessado diretamente e nenhum segredo existe
no frontend.

## Estrutura

| Diretório | Conteúdo |
|---|---|
| `backend/` | Arquivo de mensagens, contas, etiquetas, classificações, anexos e RLS por tenant |
| `frontend/` | Interface com login/MFA pelo Core e somente componentes do APLICOM Vision |

## Fase 1 implementada

- Contas IMAP por dono, com host, porta, TLS, usuário, caixa e envelope cifrado
  devolvido pelo Core; o segredo em claro nunca é persistido no CLASSIXMAIL.
- Dono sincroniza a conta pelo Core (`email.inbox_sync`); leitores autorizados
  da mesma empresa apenas leem e classificam, sem poder copiar.
- Cópia fiel em `archived_messages`, imutável, com SHA-256, cabeçalhos e anexos.
- Classificações `fabrica`, `pessoa` e fallback reservado `Diversos`.
- Etiqueta única de 2 a 24 caracteres, com ajuste manual sem alterar o `.eml`.
- Filtros por conta, origem, etiqueta, período e texto.
- Enquanto a capacidade não estiver publicada pela ERL, o Core responde
  `403 CAPABILITY_NOT_PUBLISHED` e nada é gravado; o CLASSIXMAIL não mantém gate
  local nem simula mensagem recebida.
- RLS `ENABLE` + `FORCE`, policy `p_tenant` e `GRANT` à role `classixmail_app`.

## Etapas concluídas

- **A — congelar e provar:** `RETENCAO.md` e `tests/unit/retencao.test.ts`
  congelam a base do arquivador antes de qualquer corte.
- **B — UI nova:** o frontend consome somente as rotas do arquivador.
- **C — corte do legado:** caixas, domínios, templates, campanhas, destinatários,
  envios e outbox de `email.send` foram removidos. A migração
  `0004_corte_legado.sql` aborta se houver dados e preserva a função de
  imutabilidade e as tabelas do acervo. `tests/unit/corte.test.ts` prova a
  remoção e a coerência do ecossistema.
- **D — acervo multi-conta:** migração `0005_propriedade_e_imap.sql` com dono,
  configuração IMAP, leitores autorizados, cursor/UIDVALIDITY e sincronização
  real via Core. A conta sem dono (legado) fica inacessível até receber dono por
  intervenção administrativa segura.
- **E — decisão separada:** `email.event_ingest` continua no catálogo universal
  como `a_homologar`, sem consumidor no CLASSIXMAIL.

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
