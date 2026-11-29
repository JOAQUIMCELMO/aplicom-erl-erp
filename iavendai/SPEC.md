# APLICOM IAVENDAI — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM IAVENDAI |
| Família / categoria | Gestão empresarial |
| Finalidade | ERP empresarial |
| Código de aplicativo | `APLICOM_IAVENDAI` |
| Repositório | `iavendai/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

## 2. Fronteira de responsabilidade

**Fica no backend do IAVENDAI (D6):** plano de contas, lançamentos, inventário,
centros de custo, conciliação, fechamento e relatórios gerenciais.

**Fica no APLICOM Core:** identidade, `tenant_id`, autorização de capacidade,
segredos, conectores, idempotência, auditoria, medição e quota.

**Fica no APLICOM Vision:** exclusivamente design e layout das telas.

**Proibido:** acesso direto a fornecedor, credencial no frontend, duplicar regra
universal que já existe no Core, implementar conector próprio.

## 3. Requisitos funcionais

- **RF-IAV-001 — Cadastro organizacional.** Cadastrar empresa, filiais, centros de custo e departamentos, todos vinculados ao `tenant_id` do token.
- **RF-IAV-002 — Plano de contas.** Manter hierarquia de contas com código único por tenant, permitindo reclassificação com histórico.
- **RF-IAV-003 — Lançamentos contábeis.** Registrar lançamentos com débito e crédito balanceados; gravação parcial deve ser impossível.
- **RF-IAV-004 — Emissão fiscal (fail-closed).** A rota de emissão existe apenas para negar com segurança: `fiscal.document_process` está a homologar (D17), devolve `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem chamar o Core, sem gravar `executions` e sem mudar status. O IAVENDAI não conhece URL, chave ou fornecedor fiscal.
- **RF-IAV-005 — Inventário.** Controlar entrada, saída e movimentação de estoque com saldo por item e local.
- **RF-IAV-006 — Conciliação.** Comparar lançamentos internos com linhas de extrato registradas explicitamente no backend (o Core não expõe endpoint de extrato e nenhum é inventado) e marcar divergências para revisão humana. O vínculo com CLASSIXPAY é apenas metadado/capacidade via Core.
- **RF-IAV-007 — Fechamento.** Executar fechamento periódico com bloqueio de lançamentos retroativos após a data de corte.
- **RF-IAV-008 — Relatórios.** Gerar balanço, DRE e relatório de fluxo de caixa a partir dos lançamentos consolidados do tenant.

## 4. Critérios de aceitação

- **CA-IAV-001** — Nenhum registro de uma empresa aparece para outra; toda consulta usa o `tenant_id` do token.
- **CA-IAV-002** — Um lançamento desbalanceado é rejeitado e não gera nenhuma linha de audit trail no app.
- **CA-IAV-003** — A emissão fiscal é negada com segurança: `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem chamar o Core, sem gravar `executions` e sem `trace_id`, porque nenhuma execução ocorre.
- **CA-IAV-004** — Falha do fornecedor é recebida como erro normalizado; nenhuma mensagem crua é exibida na interface.
- **CA-IAV-005** — Após o fechamento, uma tentativa de lançamento retroativo retorna erro e não altera o saldo.
- **CA-IAV-006** — O frontend não contém chave de API, URL de fornecedor nem segredo de conector.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `email.send` | Notificações de fechamento e relatórios | Demo determinística do Core (echo), não é envio real |
| `fiscal.document_process` | Emissão de documentos fiscais | A homologar com documentação oficial |
| `payment.charge` | Recebimentos conciliados | A homologar com documentação oficial |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).
> `fiscal.document_process` e `payment.charge` são bloqueados antes de qualquer
> leitura de corpo, sem chamar o Core, sem gravar `executions` e sem alterar
> estado. Somente `email.send` (demo determinística) é executado, para avisar o
> fechamento do período.

## 6. Estado

Fatia vertical implementada em `backend/` e `frontend/`. Banco próprio
`aplicom_iavendai` com RLS por tenant; interface em APLICOM Vision; aviso
permanente de homologação nas telas. Ver `backend/README.md`,
`frontend/README.md` e o `GUIA_EXECUCAO.md` para comandos e portas.
