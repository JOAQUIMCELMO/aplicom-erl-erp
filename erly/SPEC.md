# APLICOM ERLy — Especificação funcional

## 1. Identidade

| Campo | Valor |
|---|---|
| Nome oficial | APLICOM ERLy |
| Família / categoria | Inteligência artificial |
| Finalidade | Agente do ecossistema e manual de uso vivo |
| Código de aplicativo | `APLICOM_ERLY` |
| Repositório | `erly/` |
| Camada | Aplicativo — fora do APLICOM Core |
| Dependências | `@aplicom/base`, `@aplicom/vision` |

> O nome oficial mantém a capitalização `ERLy`. O código interno normalizado é
> `APLICOM_ERLY`, usado apenas em credenciais e identificadores.

## 2. Fronteira de responsabilidade

**ERLy é um agente dentro do ecossistema.** Ele conversa com a pessoa,
conhece o sistema inteiro e serve como manual de uso vivo. Não é um provedor
de IA, não possui modelo próprio e não é um clone de outro aplicativo.

**Fica no backend do ERLy (D6):** conversas, histórico por sessão, templates de
prompt, seleção de contexto do tenant, avaliação de respostas, moderação local
de entradas e saídas, preferências, privacidade (LGPD), base de conhecimento
oficial local e o gate fail-closed das capacidades a homologar.

**Fica no APLICOM Core:** identidade, MFA, tenant, autorização de capacidade,
idempotência, auditoria, medição e segredos. O ERLy consulta o plano e a cota da
AIDIA apenas como metadado; nenhum código da AIDIA é importado ou copiado.

**Hierarquia:** a AIDIA é a 6ª Base, de governança de IA. As 12 aplicações filhas são classixmail, classixpay, classixpresto, classixquesty, oficina, rcafacil, webnetshop, entregas, ERLy, IAVENDAI, CONVENS e Clinic. O ERLy é o agente principal; o espelho em cada app
é perfil/escopo conversacional, nunca cópia, fork ou importação de código.

**Fica no APLICOM Vision:** exclusivamente layout da conversa, do manual, do
editor de prompt, do contexto e do painel de homologação, no padrão
`APLICOM_V1`.

**Proibido:** chamar provedor de IA diretamente, guardar chave de modelo,
enviar documento de um tenant como contexto de outro, apresentar resposta não
homologada como confiável, inventar informação sem documentação oficial,
copiar, clonar ou renomear arquivos da AIDIA, criar CSS local, sync externo,
MCP, desktop, licença/Premium ou canal de custo nesta fatia.

## 3. Forma de resposta

**Consulta determinística (padrão recomendado e único modo ativo).** A base de
conhecimento é local, curada e determinística: a mesma pergunta, com o mesmo
contexto autorizado do tenant, produz a mesma resposta. Cada resposta declara a
fonte documental e a origem de cada trecho de contexto usado. Se não há
fundamento, o agente informa que não encontrou a informação e não inventa.

Toda saída passa pela moderação local antes de ser exibida. Uma saída bloqueada
não apresenta fonte, não herda a situação de fundamento e registra a situação
`bloqueado_pela_politica`. Mensagens só são aceitas em conversa aberta; o
histórico de conversa encerrada continua legível.

Geração por `ai.completion`, busca por `embedding.create` e verificação externa
por `moderation.check` permanecem **a homologar**. As três rotas de execução
são bloqueadas em `onRequest`, antes de ler corpo, autenticar, chamar o Core,
registrar execução ou mudar estado, com `403 CAPABILITY_NOT_PUBLISHED` e sem
detalhe técnico, código da capacidade ou estado alterado.

Nenhum modelo é publicado sem documentação oficial e homologação ERL. O único
caminho de efeito externo é `email.send`, usado para relatório de avaliação
como demo determinística do Core, com `execution_id` e `trace_id` registrados.

## 4. Requisitos funcionais

- **RF-ERL-001 — Conversa.** Criar sessão de conversa por usuário e tenant, com histórico limitado por política de retenção.
- **RF-ERL-002 — Prompt.** Manter templates versionados e aprovados, com variáveis explícitas e proibição de segredo no texto.
- **RF-ERL-003 — Contexto.** Selecionar documentos apenas do mesmo tenant para composição do contexto, com trilha de origem e uso efetivo na resposta.
- **RF-ERL-004 — Gate de execução.** Negar `ai.completion` antes de corpo, Core, execução e estado enquanto a capacidade não for homologada.
- **RF-ERL-005 — Busca semântica.** Negar `embedding.create` nas mesmas condições; nenhum índice vetorial é construído nesta fatia.
- **RF-ERL-006 — Avaliação.** Registrar nota, correção e motivo de resposta inadequada para revisão humana.
- **RF-ERL-007 — Moderação.** Bloquear localmente entrada ou saída que contenha credencial ou tente alterar instruções, antes de exibir ou gravar, em todos os campos de texto aceitos pela API.
- **RF-ERL-008 — LGPD.** Aplicar exportação, exclusão de conversa e anonimização de mensagens, preferências e notificações conforme solicitação registrada.
- **RF-ERL-009 — Manual de uso.** Responder perguntas sobre o ecossistema por consulta determinística à documentação oficial, sempre com fonte.
- **RF-ERL-010 — Metadado de plano e cota.** Reconhecer plano e cota da AIDIA como metadado do tenant, sem ler tabela, código ou banco da AIDIA e sem inventar valores. O metadado é observável em `GET /api/v1/erly/metadado/plano-cota`, com `plano: null`, `cota: null` e fonte declarada.

## 5. Critérios de aceitação

- **CA-ERL-001** — Documento ou conversa de um tenant nunca entra no contexto de outro.
- **CA-ERL-002** — Nenhuma chave de provedor de IA existe no repositório, no servidor do app ou no navegador.
- **CA-ERL-003** — Modelo sem homologação ERL não pode ser selecionado na interface; a lista publicada está vazia.
- **CA-ERL-004** — Nenhuma resposta é apresentada como gerada por modelo. A resposta oficial declara modo `consulta_oficial` e fonte, sem `execution_id` de inferência.
- **CA-ERL-005** — Texto classificado como sensível pela política local é bloqueado antes de exibição, gravação ou chamada ao Core.
- **CA-ERL-006** — Tentativa de usar capacidade a homologar devolve erro normalizado `403 CAPABILITY_NOT_PUBLISHED`, sem detalhe técnico e sem estado alterado, mesmo sem token ou com corpo corrompido.
- **CA-ERL-007** — Nenhum arquivo, módulo, rota ou nome da AIDIA é copiado, clonado ou renomeado dentro de `erly/`.
- **CA-ERL-008** — Conversa encerrada não aceita mensagem; o histórico permanece disponível ao mesmo tenant.
- **CA-ERL-009** — Relatório repetido com a mesma chave reaproveita a execução sob trava atômica; chave com caracteres fora do formato permitido é recusada.
- **CA-ERL-010** — A interface mostra o `mensagem_id` da resposta, permite selecionar documentos do tenant, exportar dados e retorna ao login em `401`.
- **CA-ERL-011** — Aviso de bloqueio distingue saída bloqueada de resposta fundamentada; nenhuma fonte é exibida quando a saída foi bloqueada.

## 6. Capacidades consumidas do Core

| Capacidade | Uso | Situação |
|---|---|---|
| `ai.completion` | Geração de respostas | A homologar — bloqueio fail-closed |
| `embedding.create` | Indexação e busca semântica | A homologar — bloqueio fail-closed |
| `moderation.check` | Verificação externa de conteúdo | A homologar — bloqueio fail-closed |
| `email.send` | Relatório de avaliação | Demo determinística do Core (echo), não é envio real |

> Nenhuma capacidade marcada como "a homologar" é considerada real até que a
> documentação oficial do fornecedor e as permissões ERL sejam validadas (D17).

## 7. Estado

ERLy-1 implementada do zero: backend com banco `aplicom_erly`, role `erly_app`
sem `BYPASSRLS` e nove tabelas sob RLS `ENABLE`/`FORCE`; frontend `APLICOM_V1`
sem CSS local ou segredo; perfil `APLICOM_ERLY` registrado na base. Consulta
determinística é o único modo ativo. Geração e moderação externas seguem
bloqueadas. A revisão ERLy-1 aplicou as dezoito correções autorizadas, com
cobertura de moderação ampliada, saída bloqueada sem fonte, contexto efetivo na
resposta, idempotência atômica, LGPD completa, erro `403` sem detalhe e
metadado de plano/cota observável. O registro da validação encadeada está no
`README.md` da raiz.
