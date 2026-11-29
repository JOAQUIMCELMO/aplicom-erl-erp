# APLICOM CLASSIXQUESTY — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM CLASSIXQUESTY |
| Família / categoria | Serviços CLASSIX |
| Finalidade | Pesquisas e formulários |
| Código de aplicativo | `APLICOM_CLASSIXQUESTY` |
| Repositório | `classixquesty/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

## 2. Fronteira de responsabilidade

**Fica no backend do CLASSIXQUESTY (D6):** formulários, lógica condicional, questionários, respostas, anonimato, prazos, amostragem e relatórios agregados.

**Fica no APLICOM Core:** identidade, autorização de capacidade, convites por e-mail, notificações, segredos, auditoria, medição e retenção de eventos.

**Fica no APLICOM Vision:** exclusivamente layout do editor de perguntas, formulário respondido e painel de resultados.

**Proibido:** usar serviço externo de pesquisa diretamente, guardar lista de respondentes fora do tenant e expor identidade de resposta anônima.

## 3. Requisitos funcionais

- **RF-QST-001 — Formulário.** Criar formulário com perguntas, tipos de resposta e validações, versionado a cada alteração publicada.
- **RF-QST-002 — Lógica condicional.** Definir saltos e perguntas exibidas conforme resposta anterior.
- **RF-QST-003 — Distribuição.** Gerar links por tenant e enviar convites via `email.send` do Core, sem revelar lista de convidados a terceiros.
- **RF-QST-004 — Resposta.** Registrar submissão uma única vez por participante, com carimbo de data e origem controlada.
- **RF-QST-005 — Anonimato.** Permitir pesquisa sem identificação do respondente, descartando metadados que possam reidentificá-lo.
- **RF-QST-006 — Prazo.** Encerrar automaticamente no fim do período, bloqueando novas respostas.
- **RF-QST-007 — Relatório.** Agregar resultados por pergunta e segmento permitido, com mínimo amostral para evitar reidentificação.
- **RF-QST-008 — LGPD.** Registrar consentimento e aplicar exclusão ou anonimização de respostas conforme política do tenant.

## 4. Critérios de aceitação

- **CA-QST-001** — Formulário e resposta de um tenant nunca aparecem para outro.
- **CA-QST-002** — Duas submissões do mesmo participante não geram duas respostas válidas.
- **CA-QST-003** — Pesquisa anônima não expõe e-mail, IP ou identificador do respondente no relatório.
- **CA-QST-004** — Convite enviado usando `email.send` possui `trace_id` do Core.
- **CA-QST-005** — Após o prazo, nova resposta é recusada sem gravar dado parcial.
- **CA-QST-006** — Exclusão solicitada sob LGPD remove a resposta ou a anonimiza conforme a política registrada.

## 5. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `email.send` | Convites e lembretes de participação | Demo determinística do Core (echo), não é envio real |
| `survey.create` | Publicação de pesquisa em serviço externo | A homologar: bloqueada sem chamada ao Core (D17) |
| `notification.push` | Lembrete de prazo | A homologar: bloqueada sem chamada ao Core (D17) |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).

## 6. Estado

Fatia vertical implementada em `backend/` e `frontend`, com banco próprio
`aplicom_classixquesty`, role `classixquesty_app` sem `BYPASSRLS` e RLS fail-closed
por tenant. O backend registra formulários versionados, perguntas, convites,
respostas únicas por participante, pesquisas anônimas, prazos, relatórios agregados
com mínimo amostral e ações de LGPD. `capacidadeExecutavel()` da base bloqueia
`survey.create` e `notification.push`: `publish-external` e `remind` devolvem
`403 CAPABILITY_NOT_PUBLISHED` sem chamar o Core, sem gravar `executions` e sem
efeito externo. Não há serviço externo de pesquisa, webhook ou credencial de
provedor. Somente `email.send` é executado para convites, com `execution_id` e
`trace_id` gravados.

O frontend faz login e MFA pelo Core, usa somente o APLICOM Vision e exibe a
situação das três capacidades com aviso explícito de homologação.

RF-QST-002 (lógica condicional com saltos) fica **fora desta fatia**: nenhuma regra
de exibição condicional é apresentada como implementada. A inclusão será feita em
iteração posterior, com campo próprio no snapshot versionado e validação no backend,
sem introduzir serviço externo nem capacidade não homologada.
