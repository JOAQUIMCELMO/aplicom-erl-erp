# Backend do APLICOM CLASSIXMAIL

Backend do arquivador multi-conta. O CLASSIXMAIL **não envia e não recebe
e-mail**: ele conecta contas, guarda uma cópia fiel da mensagem original e
classifica o acervo por etiqueta curta e editável.

## Fronteira

| Responsabilidade | Onde fica |
|---|---|
| Contas, cópia fiel, anexos, etiquetas e classificações | Este backend |
| Leitura efetiva do provedor, identidade, capacidade, segredo, auditoria e medição | APLICOM Core |
| Layout e componentes visuais | APLICOM Vision |

O CLASSIXMAIL não acessa provedor de e-mail diretamente e não guarda senha em
claro. Quem lê a caixa é o conector `imap_readonly` do APLICOM Core, por meio da
capacidade `email.inbox_sync`; o cadastro provisiona o segredo no Core
(`POST /api/v1/connectors/email-accounts/secret`) e o backend persiste apenas o
envelope cifrado `v2:<tenant>:…` devolvido por ele. O token é validado pelo JWKS
público do Core (`jose`) e `app_id` é conferido com `codigoCanonicoAplicativo`.

`POST /email-accounts/:id/sync` exige pessoa autenticada e só o dono
(`owner_user_id`) pode sincronizar. A propriedade é verificada antes de qualquer
chamada externa; leitores autorizados apenas leem e classificam. Enquanto
`email.inbox_sync` não estiver publicada, o Core responde
`403 CAPABILITY_NOT_PUBLISHED` e nada é gravado. Não existe rota que simule
mensagem recebida, provedor ou evento externo.

> O legado de caixas, domínios, templates, campanhas, destinatários, envios e
> `email.send` foi removido na Etapa C. A migração
> `drizzle/0004_corte_legado.sql` aborta se ainda houver dados nas tabelas
> antigas e só então as remove, sem `CASCADE`. A credencial de máquina do
> CLASSIXMAIL continua no Core para executar `email.inbox_sync`.

## Banco

Banco exclusivo `aplicom_classixmail` com a role `classixmail_app` sem
`BYPASSRLS`. A tabela de controle é `classixmail_schema_migrations`. Todas as
tabelas de tenant têm `tenant_id`, RLS `ENABLE` + `FORCE` e política fail-closed.
O contexto é definido por `set_config('app.current_tenant', $2, true)` dentro da
transação.

| Tabela | Papel |
|---|---|
| `email_accounts` | Conta com dono, configuração IMAP e envelope cifrado; nunca a senha em claro |
| `email_account_viewers` | Leitores autorizados pelo dono a consultar e classificar |
| `classifications` | Fábrica, pessoa e fallback reservado `Diversos` |
| `archived_messages` | Cópia fiel `.eml`, imutável, com hash e metadados |
| `attachments` | Anexos imutáveis com hash e conteúdo |
| `message_annotations` | Etiqueta curta e editável, separada do original |

A migração do arquivador é `drizzle/0003_arquivador.sql`. Ela usa o trigger
`fn_classixmail_immutable()` já existente para bloquear `UPDATE` e `DELETE` em
`archived_messages` e `attachments`. A migração `0004_corte_legado.sql` remove
as tabelas de campanha/envio com guarda de dados e prova, ao final, que a função
e as tabelas do arquivador continuam presentes. A migração
`0005_propriedade_e_imap.sql` adiciona dono, configuração IMAP e a tabela de
leitores; conta legada sem dono fica inacessível.

## Preparação

```powershell
# como superusuário, uma vez
psql -c 'CREATE DATABASE aplicom_classixmail;'

cd 'D:\Aplicom\APLICOM ERL\classixmail\backend'
node 'C:\Users\joaqu\AppData\Local\Temp\opencode\npm-portable\package\bin\npm-cli.js' install
# exporte as variáveis de .env.example (CLASSIXMAIL_APP_PASSWORD é obrigatório)
npm run db:bootstrap   # cria classixmail_app, senha e privilégios
npm run db:migrate     # tabelas, índices, RLS e grants (idempotente)
npm run build
npm test
```

## Endpoints

Prefixo `/api/v1/classixmail`. Todos exigem `Authorization: Bearer <token
emitido pelo Core>` exceto `/health`. O `tenant_id` nunca é aceito no corpo.

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/health` | Status público do aplicativo |
| POST | `/email-accounts` | Cadastrar conta IMAP (`host`, `port`, TLS, `username`, `password`, caixa); o dono vem do token |
| GET | `/email-accounts` | Listar contas visíveis para o usuário (dono ou leitor) |
| GET | `/email-accounts/:id/viewers` | Listar leitores autorizados (somente dono) |
| POST | `/email-accounts/:id/viewers` | Autorizar leitor da mesma empresa (somente dono) |
| DELETE | `/email-accounts/:id/viewers/:userId` | Revogar leitor (somente dono) |
| POST | `/email-accounts/:id/sync` | Sincronizar somente como dono, via `email.inbox_sync` do Core |
| POST | `/classifications` | Criar fábrica, pessoa ou `Diversos` com regras |
| GET | `/classifications` | Listar etiquetas do tenant |
| PATCH | `/classifications/:id` | Editar etiqueta, regras ou status |
| GET | `/messages` | Filtrar por conta, origem, etiqueta, período e texto |
| GET | `/messages/:id` | Metadados, etiqueta e classificação |
| GET | `/messages/:id/raw` | Baixar o `.eml` fiel (`message/rfc822`) |
| GET | `/messages/:id/attachments` | Listar anexos |
| GET | `/messages/:id/attachments/:attachmentId` | Baixar anexo |
| PATCH | `/messages/:id/annotation` | Ajustar etiqueta manual ou classificação |

### Padrão de etiqueta

- Uma etiqueta por mensagem, de 2 a 24 caracteres.
- Letras (com acento), números, espaço, hífen e sublinhado.
- `Diversos` é reservado, criado por tenant e não pode ser renomeado.
- Origem social e tipo da classificação são metadados, não texto da etiqueta.

### Regras de classificação

`remetentes`, `dominios`, `assuntos` e `palavras`, com até 100 termos por lista.
A primeira classificação ativa que casar vence; sem regra, `Diversos`. O ajuste
manual nunca é sobrescrito por renomeação automática da classe.

## Validação

Suíte E2E com Core real (JWKS via HTTP na porta 55437, inject para as demais
chamadas), fake IMAP no Core de teste, banco Core em 55432 e banco CLASSIXMAIL
separado. Cobre contas, dono, leitores autorizados, revogação, classificação por
regra, fallback `Diversos`, cópia fiel byte a byte, anexos, deduplicação, edição
de etiqueta, propagação de renomeação, isolamento entre tenants e a negação
`CAPABILITY_NOT_PUBLISHED` sem gravação. A suíte completa soma 57 testes.

Os testes unitários `retencao.test.ts` e `corte.test.ts` congelam,
respectivamente, o que precisa ficar e o que precisa ter saído. Eles falham se
alguém reintroduzir campanha/envio ou apagar uma base do arquivador.
