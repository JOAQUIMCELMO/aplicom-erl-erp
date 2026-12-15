# AGENTS — APLICOM CLASSIXMAIL

Instruções específicas deste aplicativo. As regras comuns do ecossistema ficam no
`AGENTS.md` da raiz; as ordens operacionais do usuário ficam fora do repositório.

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM CLASSIXMAIL |
| Código | `APLICOM_CLASSIXMAIL` |
| Categoria | Serviços CLASSIX — arquivamento e classificação de e-mails |
| Natureza | Aplicativo; não é orquestrador |
| Backend | `classixmail/backend/` (`@aplicom/classixmail-backend`) |
| Frontend | `classixmail/frontend/` (`@aplicom/classixmail-frontend`) |

Banco isolado `aplicom_classixmail`, role `classixmail_app` sem `BYPASSRLS` e
tabela de controle `classixmail_schema_migrations`.

## 2. Fronteira

- **Neste backend:** contas IMAP, dono e leitores, cópia fiel `.eml`, anexos,
  classificações, etiquetas, anotações, regras e consultas.
- **No APLICOM Core:** leitura efetiva pelo conector `imap_readonly`, segredo
  cifrado, identidade, autorização de capacidade, idempotência, auditoria e custo.
- **No APLICOM Vision:** somente tokens/classes/CSS, kit de UI e shell.
- **Neste frontend:** telas, eventos e apresentação do que a API devolve.

Proibido: envio, recebimento para o usuário, resposta, encaminhamento e
campanhas; acesso direto a IMAP/POP3/SMTP ou a fornecedor; senha em claro,
envelope de segredo, chave de API ou URL privada no banco deste app, no
navegador ou no repositório; acesso ao banco do Core; gate local de
homologação no aplicativo.

## 3. Regras de domínio que não mudam sem decisão

- O tenant vem do token validado. Toda tabela de tenant tem `tenant_id`, RLS
  `ENABLE` + `FORCE`, política `p_tenant` e `GRANT` à role `classixmail_app`.
- A credencial IMAP vai por TLS somente a
  `POST /api/v1/connectors/email-accounts/secret`; o app guarda apenas o envelope
  `v2:<tenant>:…` e nunca o devolve na API (`semSegredo` em `server/routes.ts`).
- Só o dono (`owner_user_id`) sincroniza, copia e gerencia leitores. Leitores
  autorizados da mesma empresa apenas leem e classificam; conta legada sem dono
  fica inacessível até intervenção administrativa segura. Usuário de outro
  tenant nunca é dono nem leitor.
- `archived_messages` e `attachments` são imutáveis por trigger
  (`fn_classixmail_immutable()`); etiqueta e classificação vivem em
  `message_annotations`, mutáveis por desenho. Ajuste manual não altera o `.eml`.
- `(tenant_id, account_id, external_message_id)` é único: repetir a mensagem não
  duplica anexo nem etiqueta. `.eml` é servido byte a byte como
  `message/rfc822`.
- Etiqueta única de 2 a 24 caracteres; `Diversos` é fallback reservado e
  protegido contra renomeação/troca de tipo. A primeira classificação ativa que
  casar vence; regras e origem social são metadados separados do texto da
  etiqueta.
- A autorização de `email.inbox_sync` é exclusiva do Core/PDP. Sem publicação, o
  Core responde `403 CAPABILITY_NOT_PUBLISHED` e nada é gravado. Não criar gate
  local, não simular mensagem e não reintroduzir `exigirHomologacao` no
  middleware.
- `email.send` foi removido na Etapa C, inclusive do catálogo de permissões do
  app no Core; `email.event_ingest` segue `a_homologar` e sem consumidor.

## 4. Estado da capacidade `email.inbox_sync` — não presumir

- **VERIFICADO no código:** `aplicom/src/motor/capacidades.ts:23` marca
  `status: 'implementada'` e `documentacaoOficial: true`;
  `aplicom/tests/motor.test.ts:278,393` esperam
  `capacidadeExecutavel('email.inbox_sync') === true`.
- **DECLARADO em documentos do app:** `SPEC.md`, `README.md` e
  `CHECKLIST_HOMOLOGACAO_INBOX_SYNC.md` ainda descrevem a publicação ERL como
  pendente e o catálogo universal como `a_homologar`.
- **DESCONHECIDO:** estado do catálogo executável no banco do Core; exige acesso
  administrativo e conferência com `COMO_PUBLICAR_INBOX_SYNC.md`. Nenhum desses
  textos muda sem decisão da ERL.

Promoção exige dois portões independentes (banco do Core + catálogo universal).
Plano, oferta, limites, custos em centavos inteiros, tenant piloto, operador e
justificativa são decididos pela ERL — nunca estimados pelo aplicativo.

## 5. Validação

```powershell
# backend
cd 'D:\Aplicom\Aplicom ERL\classixmail\backend'
npm run build
npx vitest run tests/unit   # sem banco; suíte completa `npm test` exige Core e DB isolado

# frontend
cd 'D:\Aplicom\Aplicom ERL\classixmail\frontend'
npm run validar             # padrão APLICOM_V1
npm run typecheck
npm run build
npx vitest run tests/unit
```

E2E (`tests/e2e/arquivador.test.ts` e `tests/e2e/fluxo-real.test.ts`) exige
cluster isolado, migrações e capacidade publicada. Nunca apontar a suíte para
produção. Guardas de retenção: `backend/tests/unit/retencao.test.ts` e
`corte.test.ts` — falham se o acervo, a imutabilidade ou a fronteira voltarem
ao contrato de campanha/envio.

## 6. Arquivos de verdade

- `SPEC.md` — RF-ARQ-001..010 e CA-ARQ-001..010; fronteira e conceitos.
- `RETENCAO.md` — lista branca congelada na Etapa C e baseline de rollback.
- `DOSSIE_HOMOLOGACAO_INBOX_SYNC.md`, `CHECKLIST_HOMOLOGACAO_INBOX_SYNC.md`,
  `COMO_PUBLICAR_INBOX_SYNC.md` e `scripts/publicar_inbox_sync.sql` — promoção.
- `backend/README.md` e `frontend/README.md` — execução, banco e rotas.
- `.env.example` — somente nomes de variáveis; valores ficam fora do repo.
