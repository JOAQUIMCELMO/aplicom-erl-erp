# APLICOM RCAFácil — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM RCAFácil |
| Família / categoria | Gestão comercial |
| Finalidade | CRM e força de vendas |
| Código de aplicativo | `APLICOM_RCAFACIL` |
| Repositório | `rcafacil/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

Aliases de migração, sem uso como nome canônico: `APLICOM_RCA`, `rca/`, banco
`aplicom_rca`, role `rca_app`, tabela `rca_schema_migrations` e credencial
`rca.empresa-a` quando já criada.

## 2. Fronteira de responsabilidade

**Fica no backend do RCAFácil (D6):** funil de vendas, contatos, oportunidades,
atividades, metas, comissões e previsão.

**Fica no APLICOM Core:** autenticação, permissão de capacidade, envio de e-mail,
notificações, segredos, auditoria e medição.

**Fica no APLICOM Vision:** exclusivamente layout das telas de funil, lista e
formulários.

**Proibido:** o RCAFácil não implementa envio de e-mail próprio, não guarda token de
fornecedor e não conhece conectores.

## 3. Requisitos funcionais

- **RF-RCAFACIL-001 — Contatos.** Cadastrar pessoas e organizações com deduplicação por e-mail dentro do tenant.
- **RF-RCAFACIL-002 — Funil.** Definir etapas configuráveis e mover oportunidades registrando data, responsável e motivo.
- **RF-RCAFACIL-003 — Atividades.** Registrar ligações, reuniões e tarefas com data de vencimento e conclusão.
- **RF-RCAFACIL-004 — Proposta.** Gerar proposta comercial a partir da oportunidade, com versionamento e aprovação interna.
- **RF-RCAFACIL-005 — Disparo de e-mail.** Solicitar envio ao Core via `email.send`, usando modelo aprovado e sem expor destinatário a terceiros.
- **RF-RCAFACIL-006 — Metas.** Definir metas por vendedor e período, calculando atingimento a partir de oportunidades fechadas.
- **RF-RCAFACIL-007 — Comissão.** Calcular comissão segundo regra parametrizada pelo tenant, com revisão antes do pagamento.
- **RF-RCAFACIL-008 — Previsão.** Classificar oportunidades em probabilidade e gerar previsão de receita por período.

## 4. Critérios de aceitação

- **CA-RCAFACIL-001** — Contato de um tenant nunca aparece na busca de outro tenant.
- **CA-RCAFACIL-002** — Mover oportunidade entre etapas grava histórico completo, inclusive quem moveu e quando.
- **CA-RCAFACIL-003** — Um e-mail disparado pelo RCAFácil gera `execution_id` e `trace_id` do Core, sem revelar segredo de conector.
- **CA-RCAFACIL-004** — Proposta sem aprovação interna não entra no cálculo de comissão.
- **CA-RCAFACIL-005** — O login de usuário final usa o Core, inclusive com MFA quando habilitado.
- **CA-RCAFACIL-006** — O frontend não possui chave de API nem endereço de provedor de e-mail.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `email.send` | Disparo de propostas e acompanhamento | Demo determinística do Core (echo), não é envio real |
| `notification.push` | Lembretes de atividades | A homologar com documentação oficial |
| `survey.create` | Pesquisa de satisfação pós-venda | A homologar com documentação oficial |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).

## 6. Estado

Fatia vertical implementada em `backend/` e `frontend/`. Os requisitos
RF-RCAFACIL-001 a 008 e os critérios CA-RCAFACIL-001 a 006 têm implementação e testes E2E
com Core real:

- autenticação com token emitido pelo Core e validado pelo JWKS público;
- isolamento por tenant com RLS fail-closed em banco exclusivo;
- histórico de etapas com ator, motivo e data;
- proposta versionada com aprovação interna obrigatória antes do envio;
- `email.send` chamado no Core, devolvendo `execution_id` e `trace_id`;
- comissões calculadas somente sobre propostas aprovadas;
- previsão ponderada por probabilidade e metas com atingimento;
- frontend com login/MFA pelo Core, sem segredo no navegador, usando somente
  classes, grid e shell publicados pelo APLICOM Vision (CA-RCAFACIL-005 e 006);
- validação automática do padrão pré-definido `APLICOM_V1` no frontend.

O envio de e-mail usa o conector demo (echo) do Core. Nenhuma integração real
de fornecedor existe ou é apresentada como disponível (D17).
