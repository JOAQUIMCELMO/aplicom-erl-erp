# APLICOM CONVENS

- **Nome oficial:** APLICOM CONVENS
- **Família:** Relacionamento com o cliente
- **Finalidade:** CRM e comunicação com clientes e empresas compradoras
- **Código de aplicativo:** `APLICOM_CONVENS`
- **Repositório:** `convens/`

Especificação completa: [`SPEC.md`](./SPEC.md).

Este é um **aplicativo** autônomo, com público próprio ou compartilhado. Não é
orquestrador. Consome as fatias universais da base APLICOM e mantém isoladas em
`backend/` as regras de contato, conversa, atendimento, catálogo, pedido e LGPD.

## Fail-closed por homologação

`whatsapp.send`, `payment.charge` e a integração “tipo Bolten” estão **a homologar**
(D17). O backend usa `capacidadeExecutavel()` da base e recusa `enviar-whatsapp` e
`charge` com `403 CAPABILITY_NOT_PUBLISHED` **sem chamar o Core, sem gravar
`executions`, sem enviar mensagem externa e sem confirmar pagamento**. Não existe
rota de webhook, evento externo simulado, token de API ou credencial de provedor.
A única capacidade executada de fato é `email.send`, usada para avisos de conversa
(demo determinística do Core, não é envio real).

## Dependências sem acoplamento

A base declara as relações do CONVENS, mas nenhum código de outro app é importado:

| Destino | Tipo | Via |
|---|---|---|
| APLICOM RCAFácil | `dominio` | `metadado` — vínculo declarativo de oportunidades |
| APLICOM CLASSIXMAIL | `capacidade` | `core` — confirmações por e-mail |
| APLICOM CLASSIXPAY | `capacidade` | `core` — cobrança de pedidos da conversa (a homologar) |
| WEBNETSHOP | `capacidade` | `core` — atendimento e compra via conversa |

## Estrutura

| Diretório | Conteúdo |
|---|---|
| `backend/` | Domínio, banco próprio, RLS, JWKS do Core e bloqueio das capacidades a homologar |
| `frontend/` | Telas com APLICOM Vision, login/MFA pelo Core e aviso de homologação |

## Regras de domínio implementadas

- Contatos deduplicados por e-mail e tenant; consentimento registrado.
- Anonimização LGPD redige nome, e-mail e telefone e registra evento `anonymized`.
- Vínculo de oportunidade é referência textual, sem chamada ao RCAFácil.
- Conversas com atribuição, encerramento, eventos e tags deduplicadas.
- Mensagens recebidas registradas como `inbound`; envio via WhatsApp sempre bloqueado.
- Avisos por `email.send` com idempotência por conversa e registro de
  `execution_id`, `trace_id` e versão do conector devolvidos pelo Core.
- Catálogo conversacional com disponibilidade; pedido calcula total a partir dele,
  deduplica por conversa e rejeita itens indisponíveis ou moedas divergentes.
- Cobrança do pedido permanece pendente de homologação.

## Backend

Variáveis em `backend/.env.example`. Banco `aplicom_convens`, role `convens_app`
sem `BYPASSRLS` e tabela `convens_schema_migrations`.

```bash
cd backend
npm install
npm run db:bootstrap   # uma vez, com CONVENS_BOOTSTRAP_URL de superusuário
npm run db:migrate
npm run build
npm test
```

## Frontend

Variáveis públicas em `frontend/.env.example`: `VITE_APLICOM_CORE_URL` e
`VITE_CONVENS_API_URL`. Nenhuma chave de cliente, segredo de provedor ou dado de
cartão aparece no navegador.

```bash
cd frontend
npm install
npm run typecheck
npm run validar    # padrão APLICOM_V1 do APLICOM Vision
npm run build
npm test
```
