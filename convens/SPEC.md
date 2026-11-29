# APLICOM CONVENS — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM CONVENS |
| Família / categoria | Relacionamento com o cliente |
| Finalidade | CRM da empresa: comunicação com clientes e empresas compradoras via WhatsApp |
| Código de aplicativo | `APLICOM_CONVENS` |
| Repositório | `convens/` |
| Camada | Aplicativo — fora dos orquestradores |
| Dependências | `@aplicom/base`, APLICOM Core, APLICOM Back, APLICOM Vision |

## 2. Fronteira de responsabilidade

**Fica no backend do CONVENS (D6):** contatos, empresas compradoras, histórico de
conversas, atendimento, catálogo conversacional, pedidos originados na conversa,
roteamento, tags, relatórios e regras específicas do CRM.

**Fica na base APLICOM:** identidade, tenant, política, execução, capacidades,
auditoria, regras universais e classificação dos aplicativos.

**Fica no APLICOM Core:** autenticação de pessoas e máquinas, autorização de
capacidade, segredos, conectores homologados, idempotência, auditoria e quota.

**Fica no APLICOM Back:** esquemas, migrações e repositórios de dados com RLS.

**Fica no APLICOM Vision:** exclusivamente design e layout das telas.

**Proibido:** chamar WhatsApp, Bolten ou qualquer fornecedor diretamente; guardar
token de API no navegador; apresentar integração “tipo Bolten” como real sem
documentação oficial e autorização ERL; duplicar regra universal da base.

## 3. Requisitos funcionais

- **RF-CON-001 — Contatos:** cadastrar clientes e empresas compradoras com vínculo
  ao tenant e origem do relacionamento.
- **RF-CON-002 — Conversas:** registrar histórico por contato, com participantes,
  status e carimbo de tempo auditável.
- **RF-CON-003 — Atendimento:** distribuir conversas entre operadores do tenant e
  registrar troca de responsabilidade.
- **RF-CON-004 — Catálogo conversacional:** publicar produtos e preços usados na
  conversa, com regras de disponibilidade do próprio app.
- **RF-CON-005 — Pedido via conversa:** converter a conversa em pedido registrado
  com idempotência e status `pending_homologacao`. `execution_id` só aparece quando
  houver capacidade homologada; nesta fatia a cobrança é bloqueada.
- **RF-CON-006 — Capacidade de mensageria:** `whatsapp.send` está a homologar. Toda
  tentativa de envio devolve `403 CAPABILITY_NOT_PUBLISHED` sem chamar o Core, sem
  gravar `executions` e sem registrar mensagem enviada. Somente `email.send` é
  executado, para avisos de conversa.
- **RF-CON-007 — Integração tipo Bolten:** manter como “a homologar” até documento
  oficial e autorização ERL; nunca simular disponibilidade. Nenhuma rota de webhook.
- **RF-CON-008 — Relacionamento com RCAFácil:** usar metadado da base para ligar contatos
  do CRM às oportunidades do representante, sem importar código do RCAFácil.
- **RF-CON-009 — LGPD:** registrar consentimento e permitir anonimização por tenant.

## 4. Critérios de aceite

- Toda regra universal vem de `@aplicom/base`; nenhuma é reimplementada no app.
- Nenhuma credencial de provedor aparece no frontend.
- Capacidade não homologada retorna erro normalizado, nunca resposta falsa.
- Dados do app ficam em backend próprio com RLS por tenant.
- Nenhuma mensagem externa é enviada e nenhum pagamento é confirmado nesta fatia.

## 5. Estado

Fatia vertical implementada em `backend/` e `frontend`, com banco próprio
`aplicom_convens`, role `convens_app` sem `BYPASSRLS` e RLS fail-closed por tenant.
O backend registra contatos com consentimento e anonimização (LGPD), vínculo de
oportunidade por metadado, conversas com eventos e tags, mensagens recebidas,
catálogo e pedidos pendentes. `capacidadeExecutavel()` da base bloqueia
`whatsapp.send` e `payment.charge`: as rotas de envio e cobrança devolvem
`403 CAPABILITY_NOT_PUBLISHED` sem chamar o Core, sem gravar `executions` e sem
produzir efeito externo. Não há rota de webhook, dado de cartão ou credencial de
provedor. Somente `email.send` é executado para avisos de conversa, com
`execution_id` e `trace_id` gravados.

O frontend faz login e MFA pelo Core, usa somente o APLICOM Vision e exibe aviso
explícito de que WhatsApp, cobrança e integração tipo Bolten não estão homologados.

