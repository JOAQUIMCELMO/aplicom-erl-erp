# Ecossistema APLICOM — E R L TECNOLOGIAS

Repositórios irmãos (decisão D11). **Hierarquia canônica em três níveis**:

1. **Base:** APLICOM (`aplicom/`) — contratos, motor, regras e classificação.
2. **Serviços universais:** Core, Back, Vision, Fiscaly e AIDIA. Orquestram
   funções, dados, aparência, norma fiscal e governança de IA; nenhum é app.
3. **Aplicativos:** 12 apps finais, com ERLy como agente principal e APLICOM
   CLINIC como 12º app (fatia implementada: agenda e pacientes). Cada app
   consome somente a parte conversacional do ERLy como espelho/escopo,
   sem copiar código.

| Nível | Orquestrador / serviço | Repositório | Organiza |
|---|---|---|---|
| Base | APLICOM | `aplicom/` | instruções e padrões universais (`@aplicom/base`) |
| Serviço | APLICOM Core | `aplicom-core/` | funções: identidade, política, execução, conectores, segredos, auditoria e custo |
| Serviço | APLICOM Back | `aplicom-back/` | dados: esquemas, migrações, repositórios e RLS por tenant |
| Serviço | APLICOM Vision | `aplicom-vision/` | design e layout, somente. Nada mais. |
| Serviço | APLICOM Fiscaly | `aplicom-fiscaly/` | norma fiscal: catálogos, versões de estrutura e validação determinística |
| Serviço | APLICOM AIDIA | `aplicom-aidia/` | governança de IA: políticas, cotas, eval e controle; sem segredo e sem execução |

A base publica os contratos antes mantidos em `@aplicom/contracts`, que foi
removido. A seta de dependência é sempre: aplicativo → base/serviços universais.
A AIDIA governa; o Core executa, guarda segredos e é a fonte de custo.

## Aplicativos do ecossistema

Todos são externos ao Core (D6). Os 12 aplicativos implementados têm `README.md`
e `SPEC.md` completos; APLICOM CLINIC tem `README.md`, `SPEC.md` e
`backend/`/`frontend/` completos (fatura agenda e pacientes); demais capacidades
clínicas externas permanecem a homologar.
Nomes oficiais mantidos exatamente como informados pela E R L.

| Família / categoria | Nome oficial | Código interno | Repositório |
|---|---|---|---|
| Gestão empresarial | APLICOM IAVENDAI | `APLICOM_IAVENDAI` | `iavendai/` — backend e frontend implementados |
| Gestão comercial | APLICOM RCAFácil | `APLICOM_RCAFACIL` | `rcafacil/` — backend e frontend implementados |
| Gestão especializada | APLICOM OFICINA | `APLICOM_OFICINA` | `oficina/` — backend e frontend implementados |
| Comércio eletrônico | WEBNETSHOP | `WEBNETSHOP` | `webnetshop/` — backend e frontend implementados |
| Logística | APLICOM ENTREGAS | `APLICOM_ENTREGAS` | `entregas/` — backend e frontend implementados |
| Serviços CLASSIX | APLICOM CLASSIXMAIL | `APLICOM_CLASSIXMAIL` | `classixmail/` — backend e frontend implementados |
| Serviços CLASSIX | APLICOM CLASSIXPAY | `APLICOM_CLASSIXPAY` | `classixpay/` — backend e frontend implementados |
| Serviços CLASSIX | APLICOM CLASSIXPRESTO | `APLICOM_CLASSIXPRESTO` | `classixpresto/` — backend e frontend implementados |
| Serviços CLASSIX | APLICOM CLASSIXQUESTY | `APLICOM_CLASSIXQUESTY` | `classixquesty/` — backend e frontend implementados |
| Inteligência artificial | APLICOM ERLy | `APLICOM_ERLY` | `erly/` — backend e frontend implementados (ERLy-1) |
| Relacionamento com o cliente | APLICOM CONVENS | `APLICOM_CONVENS` | `convens/` — backend e frontend implementados |
| Saúde | APLICOM CLINIC | `APLICOM_CLINIC` | `Clinic/` — agenda e pacientes (backend e frontend implementados) |

A AIDIA não aparece nesta tabela: é o quinto serviço universal, registrado em
`ORQUESTRADORES` com o tipo `governanca_ia`. O código `APLICOM_AIDIA`, as rotas
`/api/v1/aidia/*`, o banco `aplicom_aidia` e a role `aidia_app` permanecem como
identificadores de contrato.

**Serviços CLASSIX não é APLICOM Vision.** Os aplicativos marcados como
implementados acima têm backend próprio e consomem apenas os componentes visuais
do orquestrador de design/layout. Nenhum deles contém regra de design, permissão
ou conector.

Capacidades marcadas como "a homologar" nas SPEC só entram no catálogo do Core
com documentação oficial do fornecedor e autorização ERL (D17). O catálogo
universal inclui `moderation.check` como "a homologar", o mesmo estado usado pelo
ERLy; nenhuma capacidade não publicada é executável.

Os códigos de erro de regra de negócio (`OUT_OF_STOCK`, `PERIOD_CLOSED`,
`SCHEDULE_CONFLICT`, `PLATE_CONFLICT`, `CODE_CONFLICT`, `INVALID_STATE` etc.)
agora fazem parte de `ERROR_CODES` em `@aplicom/base`, com status HTTP, mensagem
em pt-BR e `retryable` publicados. O envelope de erro não usa mais cast local
para `ErrorCode` e o `enum` do OpenAPI acompanha o catálogo. Em mensagens de erro,
os frontends traduzem esses códigos sem expor rastro ou detalhe técnico; as
confirmações de `email.send` continuam mostrando `execution_id` e `trace_id`
como registro de auditoria.

## Artigo 1

Na base fica o que é padrão universal em todo o ecossistema. O Core executa as
funções universais; o Vision organiza design/layout; o Fiscaly publica a norma
fiscal; o Back organiza os dados.
Nenhum orquestrador participa como aplicativo de negócio, e o Vision não participa
do caminho de execução.

## Estado da Parte 1

Implementação da Fase 1 escrita: schema Drizzle, migrações, contrato OpenAPI,
serviços de autenticação, PDP duplo, conector demo, idempotência, outbox,
auditoria, medição e os testes de aceitação.

## APLICOM RCAFácil — fatia vertical

O RCAFácil atende ao público de representantes comerciais: várias representadas,
vários prepostos e várias tabelas de comissão. Cada aplicativo consome da base
geral o que lhe pertence (identidade, tenant, política, execução, capacidades,
auditoria e regras universais). O que é particular do RCAFácil fica isolado no
backend do próprio aplicativo — o segundo backend — com banco `aplicom_rca`
e RLS por tenant. Banco `aplicom_rca`, role `rca_app`, tabela de controle
`rca_schema_migrations`, credencial `rca.empresa-a` (quando já existente) e o
código `APLICOM_RCA` são aliases preservados apenas para migração; o nome canônico
é **APLICOM RCAFácil** (`APLICOM_RCAFACIL`, `rcafacil/`). O Core e o RCAFácil
canonicalizam `APLICOM_RCA` em tokens e requisições antigas. O token é validado
pelo JWKS do Core e propostas usam `email.send` no Core. Detalhes em
[`rcafacil/backend/README.md`](./rcafacil/backend/README.md).

Frontend: login e MFA pelo Core, funil, atividades, propostas, metas e comissões.
Toda aparência e layout vêm do APLICOM Vision; o comando `npm run validar` confere
se a interface está dentro do padrão `APLICOM_V1`. Detalhes em
[`rcafacil/frontend/README.md`](./rcafacil/frontend/README.md).

Todo aplicativo consome fatias universais da base — identidade, tenant, política,
execução, capacidades, auditoria e regras universais — para não duplicar código.
O consumo particular de front e back, bem como regras e funções de um único app,
fica isolado no repositório e no backend desse app.

## APLICOM CLASSIXMAIL — arquivador multi-conta

O CLASSIXMAIL **não envia e não recebe e-mail para o usuário**. Ele conecta
contas IMAP em modo somente leitura, guarda uma cópia fiel da mensagem original
(`.eml`) e classifica o acervo da empresa por fábrica, pessoa ou `Diversos`, com
etiqueta curta, social e editável. Contas, mensagens, anexos, etiquetas e
classificações ficam no backend do próprio aplicativo, com banco
`aplicom_classixmail`, role `classixmail_app` sem `BYPASSRLS` e RLS por tenant.
Cada conta tem um dono (`owner_user_id`) que é o único autorizado a
sincronizar/copiar; leitores autorizados da mesma empresa apenas consultam e
classificam. A credencial real permanece no Core; o aplicativo guarda apenas o
envelope cifrado (`v2:<tenant>:…`) devolvido pelo Core e nunca o expõe na API.

`email.inbox_sync` está implementada no Core e no CLASSIXMAIL, com publicação ERL
pendente. Enquanto a capacidade não for publicada, o Core responde
`403 CAPABILITY_NOT_PUBLISHED` e nada é gravado; o aplicativo não mantém gate
local. A fatia antiga de caixas, domínios, templates, campanhas e `email.send`
foi removida na Etapa C; a migração `0004` aborta se ainda houver dados e preserva
a função de imutabilidade e as tabelas do acervo. Ver
[`classixmail/README.md`](./classixmail/README.md).

O frontend faz login e MFA pelo Core e usa somente componentes do APLICOM Vision;
`npm run validar` conferiu 0 violações e 0 regras não verificáveis. Detalhes em
[`classixmail/frontend/README.md`](./classixmail/frontend/README.md).

## APLICOM CLASSIXPAY — cobranças fail-closed

O CLASSIXPAY completa a terceira fatia vertical e a última dependência do CONVENS.
Seu backend organiza cobranças, assinaturas, reembolsos, extratos, conciliação e
disputas em banco próprio `aplicom_classixpay`, com role `classixpay_app` sem
`BYPASSRLS` e RLS por tenant. `payment.charge` e `payment.refund` constam no
catálogo universal como `a_homologar`; `payment.webhook_ingest` não consta no
catálogo universal. O CLASSIXPAY bloqueia as três localmente e devolve
`403 CAPABILITY_NOT_PUBLISHED` sem chamar o Core, sem gravar `executions` e sem
confirmar pagamento (D17). Não há rota de webhook nem dado de cartão. A única
capacidade executada é `email.send`, para aviso de cobrança pendente. Ver
[`classixpay/README.md`](./classixpay/README.md).

O frontend exibe explicitamente o bloqueio de homologação, faz login e MFA pelo
Core e usa somente o APLICOM Vision. Detalhes em
[`classixpay/frontend/README.md`](./classixpay/frontend/README.md).

## APLICOM CONVENS — CRM e comunicação fail-closed

Quarta fatia vertical. O CONVENS organiza contatos e empresas compradoras,
conversas com atendimento, tags e histórico, catálogo conversacional e pedidos
originados da conversa em banco próprio `aplicom_convens`, com role `convens_app`
sem `BYPASSRLS` e RLS por tenant. Registra consentimento e anonimização por tenant
(LGPD). O vínculo com oportunidades do RCAFácil é **somente metadado declarado na
base**: nenhum código de outro app é importado nem chamado.

`whatsapp.send`, `payment.charge` e a integração “tipo Bolten” permanecem
**a homologar** (D17). O backend usa `capacidadeExecutavel()` da base e devolve
`403 CAPABILITY_NOT_PUBLISHED` sem chamar o Core, sem gravar `executions`, sem
enviar mensagem externa e sem confirmar cobrança. Não há rota de webhook nem
credencial de provedor. A única capacidade executada é `email.send`, para avisos
de conversa (demo determinística do Core). Ver
[`convens/README.md`](./convens/README.md).

O frontend exibe o bloqueio em todas as telas, faz login e MFA pelo Core e usa
somente o APLICOM Vision. Detalhes em
[`convens/frontend/README.md`](./convens/frontend/README.md).

## APLICOM CLASSIXQUESTY — pesquisas fail-closed

Quinta fatia vertical. O CLASSIXQUESTY gerencia formulários versionados, perguntas
com validação, convites, respostas únicas por participante, pesquisas anônimas,
prazos, relatórios agregados com mínimo amostral e LGPD em banco próprio
`aplicom_classixquesty`, com role `classixquesty_app` sem `BYPASSRLS` e RLS por
tenant. O vínculo de pesquisa pós-venda do RCAFácil é capacidade declarada via Core.

`survey.create` e `notification.push` permanecem **a homologar** (D17): o backend
devolve `403 CAPABILITY_NOT_PUBLISHED` sem chamar o Core, sem gravar `executions` e
sem publicar externamente ou enviar push. Somente `email.send` é executado, para
convites de participação (demo determinística do Core). Ver
[`classixquesty/README.md`](./classixquesty/README.md).

O frontend mostra a situação das três capacidades, faz login e MFA pelo Core e usa
somente o APLICOM Vision. Detalhes em
[`classixquesty/frontend/README.md`](./classixquesty/frontend/README.md).

## APLICOM CLASSIXPRESTO — despesas fail-closed

Sexta fatia vertical. O CLASSIXPRESTO registra despesas, política por categoria e
centro de custo, alçadas de aprovação, adiantamentos, fechamento por período com
exceção justificada e lotes contábeis agregados em banco próprio
`aplicom_classixpresto`, com role `classixpresto_app` sem `BYPASSRLS` e RLS por
tenant. O lote para o ERP do mesmo tenant e o reembolso via CLASSIXPAY são
**metadado/capacidade via Core**, sem importação de código de outro app.

`fiscal.document_process` e `payment.refund` permanecem **a homologar** (D17): o
backend devolve `403 CAPABILITY_NOT_PUBLISHED` sem chamar o Core, sem gravar
`executions`, sem validar documento fiscal e sem confirmar reembolso. Somente
`email.send` é executado, para avisos de aprovação e rejeição (demo determinística
do Core). Ver [`classixpresto/README.md`](./classixpresto/README.md).

O frontend mostra a situação das três capacidades, faz login e MFA pelo Core e usa
somente o APLICOM Vision. Detalhes em
[`classixpresto/frontend/README.md`](./classixpresto/frontend/README.md).

## APLICOM OFICINA — oficina fail-closed

Sétima fatia vertical. A OFICINA cadastra veículos com placa canônica, histórico
de vigência e conversão determinística da placa cinza (`ABC1234` → `ABC1C34`),
ordens de serviço com peças, mão de obra, orçamento aprovado, agenda por box,
estoque com baixa atômica e inspeções com referências de foto fora do navegador.
Tudo fica em `aplicom_oficina`, com role `oficina_app` sem `BYPASSRLS` e RLS por
tenant. O vínculo contábil com IAVENDAI é **metadado/capacidade via Core**, sem
importar código de outro aplicativo.

`vehicle.data_query` e `fiscal.document_process` permanecem **a homologar** (D17):
as rotas devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem
chamar o Core, sem gravar `executions` e sem mudar status. Somente `email.send`
é executado, para avisar que a OS está pronta (demo determinística do Core).
Nenhum dado de placa, frota ou fornecedor é consultado fora da oficina; a placa
nunca é usada para inferir marca ou modelo. Ver
[`oficina/README.md`](./oficina/README.md).

O frontend mostra o aviso permanente de homologação, faz login e MFA pelo Core e
usa somente o APLICOM Vision. Detalhes em
[`oficina/frontend/README.md`](./oficina/frontend/README.md).

## APLICOM IAVENDAI — ERP fail-closed

Oitava fatia vertical. O IAVENDAI mantém plano de contas hierárquico com
reclassificação histórica, lançamentos com débito igual a crédito em transação
única e linhas append-only, estorno por lançamento compensatório, inventário com
saldo não negativo sob bloqueio de linha, linhas de extrato registradas no backend,
conciliação com divergência para revisão humana, fechamento com data de corte e
relatórios de balanço, DRE e fluxo de caixa. Tudo fica em `aplicom_iavendai`, com
role `iavendai_app` sem `BYPASSRLS` e RLS por tenant. CLASSIXPAY e os demais apps
são apenas metadado/capacidade via Core, sem importação de código.

`fiscal.document_process` e `payment.charge` permanecem **a homologar** (D17): as
rotas devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem chamar o
Core, sem gravar `executions` e sem mudar status. Somente `email.send` é executado,
para avisar o fechamento do período (demo determinística do Core). Nenhum extrato é
buscado em fornecedor e nenhuma credencial fiscal ou bancária existe no app. Ver
[`iavendai/README.md`](./iavendai/README.md).

O frontend mostra o aviso permanente de homologação, faz login e MFA pelo Core e
usa somente o APLICOM Vision. Detalhes em
[`iavendai/frontend/README.md`](./iavendai/frontend/README.md).

## WEBNETSHOP — checkout fail-closed

Nona fatia vertical. A WEBNETSHOP mantém catálogo com publicação controlada,
variantes, preços com vigência e carrinho por sessão; o checkout é atômico e
idempotente, trava o preço, baixa estoque com bloqueio de linha e cria o pedido
como `pending_payment`. Cancelamento e devolução aprovada devolvem estoque por
movimento compensatório. Opções de entrega são cadastradas pelo próprio tenant,
sem transportadora; vendas são agregadas por período, produto e canal. Tudo fica
em `aplicom_webnetshop`, com role `webnetshop_app` sem `BYPASSRLS` e RLS por
tenant. CLASSIXPAY, ENTREGAS e CONVENS são apenas metadado/capacidade
via Core, sem importação de código.

`payment.charge`, `payment.refund` e `shipping.quote` permanecem **a homologar**
(D17): as rotas devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem
chamar o Core, sem gravar `executions`, sem baixar estoque e sem mudar status.
Somente `email.send` é executado, para confirmar o pedido (demo determinística do
Core), com `execution_id`/`trace_id` no pedido. Nenhum pedido é marcado como pago
e nenhuma credencial de cartão ou gateway existe no app. Ver
[`webnetshop/README.md`](./webnetshop/README.md).

O frontend mostra o aviso permanente de homologação, faz login e MFA pelo Core e
usa somente o APLICOM Vision. Detalhes em
[`webnetshop/frontend/README.md`](./webnetshop/frontend/README.md).

## APLICOM ENTREGAS — logística fail-closed

Décima fatia vertical. A APLICOM ENTREGAS mantém cobertura por prefixo de CEP,
opções de entrega cadastradas pelo próprio tenant, veículos com placa convertida
localmente para o padrão Mercosul, entregadores, rotas que reservam recursos por
janela sem sobreposição sob `FOR UPDATE`, paradas ordenadas, pedidos idempotentes
com referência opaca, checkpoints append-only, comprovante com metadado no
backend, cancelamento que libera a atribuição e relatórios por período, status e
zona. Tudo fica em `aplicom_entregas`, com role `entregas_app` sem `BYPASSRLS` e
RLS por tenant. WEBNETSHOP é apenas metadado/capacidade via Core,
sem importação de código.

`shipping.quote` e `tracking.query` permanecem **a homologar** (D17): as rotas
devolvem `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, sem chamar o
Core, sem gravar `executions` e sem mudar estado. Somente `email.send` é
executado, na saída da rota e na conclusão da entrega (demo determinística do
Core), com chaves `entregas-saida-<id>` e `entregas-conclusao-<id>` e
`execution_id`/`trace_id` gravados em `notifications`. Nenhuma entrega é marcada
como paga e nenhuma transportadora ou serviço de rastreio é consultado. Ver
[`entregas/README.md`](./entregas/README.md) e
[`entregas/backend/README.md`](./entregas/backend/README.md).

O frontend mostra o aviso permanente de homologação, faz login e MFA pelo Core e
usa somente o APLICOM Vision. Detalhes em
[`entregas/frontend/README.md`](./entregas/frontend/README.md).

## APLICOM AIDIA — serviço universal de governança de IA

O quinto serviço universal, entregue na fatia AIDIA-1. O backend mantém planos por tenant, assinaturas com upgrade imediato e downgrade no ciclo, cotas com rateio determinístico por projeto, consumo idempotente e relatório de uso em banco próprio `aplicom_aidia`, com role `aidia_app` sem `BYPASSRLS` e RLS forçado por tenant. Catálogos e políticas são globais; consumo e decisões são escopados por `tenant + app + projeto`. A AIDIA não guarda segredo de provedor, não escolhe modelo, não faz fallback local e não executa capacidade: o Core continua sendo o executor, guardião de segredos e fonte de custo. `ai.completion`, `embedding.create` e `payment.charge` permanecem **a homologar** (D17): o gate fail-closed devolve `403 CAPABILITY_NOT_PUBLISHED` antes de validar corpo, chamar o Core, gravar `executions` ou alterar estado. Nenhum modelo é publicado sem documentação oficial e homologação ERL; `email.send` segue como demo determinística do Core. O custo financeiro nunca é estimado localmente: o Core ainda não o expõe em sua API, por isso o relatório mostra “não informado pelo Core”. A `SPEC.md` foi preservada integralmente como alvo normativo; a implementação atual é parcial por decisão de governança. Ver [`aplicom-aidia/README.md`](./aplicom-aidia/README.md).

O frontend faz login e MFA pelo Core, usa somente o APLICOM Vision e apresenta catálogo de planos, painel de consumo e painel de homologação, sem segredos nem chamadas externas. Detalhes em [`aplicom-aidia/frontend/README.md`](./aplicom-aidia/frontend/README.md).

## APLICOM ERLy — agente e manual de uso

Aplicativo principal, entregue como ERLy-1 e escrito do zero, sem copiar,
clonar ou renomear qualquer arquivo da AIDIA. O agente conversa com a pessoa e
serve como manual de uso vivo do ecossistema; nos demais apps, o espelho
conversacional é perfil/escopo configurado, nunca cópia de código. Responde por **consulta
determinística** à documentação oficial local, sempre com fonte declarada; quando
não há fundamento, informa que não encontrou e não inventa. O backend roda em
banco próprio `aplicom_erly`, com role `erly_app` sem `BYPASSRLS` e RLS
`ENABLE`/`FORCE`, e mantém conversas com retenção, templates versionados,
contexto por tenant, avaliação, moderação local, privacidade (LGPD) e
relatórios. `ai.completion`, `embedding.create` e `moderation.check` permanecem
**a homologar** (D17): o gate fail-closed devolve `403 CAPABILITY_NOT_PUBLISHED`
em `onRequest`, antes de ler corpo, autenticar, chamar o Core, registrar
execução ou mudar estado. Nenhum modelo é publicado, nenhuma credencial existe
no navegador e nenhum provedor é contatado; o único efeito externo é o
relatório de avaliação via `email.send`, como demo determinística com
`execution_id` e `trace_id` registrados. O plano e a cota da AIDIA são
metadado, sem leitura direta de tabela, código ou banco da AIDIA. Ver
[`erly/README.md`](./erly/README.md).

O frontend adota `APLICOM_V1` com login e MFA pelo Core, conversa, manual,
editor de prompts, contexto, avaliação e painel de homologação. Todo CSS vem do
`@aplicom/vision`; não há CSS local, segredo ou chamada externa. O perfil
`APLICOM_ERLY` foi registrado na base. Detalhes em
[`erly/frontend/README.md`](./erly/frontend/README.md).

## APLICOM Back — padrão universal de dados

O diretório `aplicom-back/` foi criado como orquestrador de dados. Ele publica o
padrão `APLICOM_DADOS_V1`: colunas universais, migrações versionadas, repositórios
por agregado e RLS fail-closed com `app.current_tenant`. Ele **não** contém tabelas
de domínio dos apps: cada aplicativo mantém seu segundo backend e banco próprio.
O validador `aplicom-back-validar` confere as migrações e distingue violações,
recomendações e não verificáveis. Ver [`aplicom-back/README.md`](./aplicom-back/README.md).

## APLICOM Fiscaly — norma fiscal

O diretório `aplicom-fiscaly/` publica a norma fiscal comum: grupos de campos da
reforma tributária, domínios fechados, aritmética em centavos (sem ponto
flutuante) e validação determinística. O catálogo nasce `homologado: false`:
estrutura sim, tabela oficial de CST/`cClassTrib`/CFOP/NCM/alíquota não. Não tem
tenant, credencial, HTTP, banco nem tela. Ver
[`aplicom-fiscaly/README.md`](./aplicom-fiscaly/README.md) e
[`SPEC.md`](./aplicom-fiscaly/SPEC.md).

## APLICOM Vision — padrão pré-definido

O pacote publica tokens, classes visuais, grid/shell e configurações
pré-definidas com regras específicas por detalhe. O verificador
`aplicom-vision-validar` lê os CSS importados e resolve referências como
`visual.card` e `${shellRegions.main}`, informando se o frontend está dentro do
padrão escolhido. Regras sem observação continuam explicitamente não
verificáveis. Nada de negócio, tenant, API ou credencial entra no pacote. Ver
[`aplicom-vision/README.md`](./aplicom-vision/README.md).

## Revisão da Parte 2

> Os registros históricos desta seção e das revalidações abaixo usam “12
> aplicativos” ou “doze backends/frontends” porque a AIDIA ainda era classificada
> como aplicativo naquela data — esse “12” não incluía Clinic. A classificação
> vigente também tem 12 aplicativos, mas a AIDIA é o quinto serviço universal e
> APLICOM CLINIC é o 12º app, registrado com fatia implementada (agenda e pacientes). Os números
> antigos permanecem como evidência da cadeia executada, não como catálogo atual.

Relatório com a conferência dos 12 aplicativos e do APLICOM Vision:
[`REVISAO_FASE2.md`](./REVISAO_FASE2.md).

## Pré-requisitos para executar

Guia completo, com comandos, roles, migrações e ressalvas: [`GUIA_EXECUCAO.md`](./GUIA_EXECUCAO.md).

- PostgreSQL com superusuário disponível para o bootstrap e as roles
  `aplicom_app` (runtime, sem `BYPASSRLS`) e `aplicom_operator` (com `BYPASSRLS`).
- `npm install` e `npm run build` em `aplicom`, depois `npm install` em `aplicom-core`.
- Exportar as variáveis de `aplicom-core/.env.example` no shell — o projeto não carrega `.env`.

```bash
cd aplicom-core
npm run db:bootstrap   # uma vez, com DATABASE_BOOTSTRAP_URL de superusuário
npm run db:migrate
npm test
```

Validação da linha de base em 27/11/2026: cadeia encadeada de **80 etapas, 0 falhas** — build dos
pacotes, 20/20 testes da base APLICOM, 6/6 testes do APLICOM Back, 84/84 testes do
Core (36 E2E), 9/9 testes do APLICOM Vision, RCAFácil 10/10 e 30/30, CLASSIXMAIL
9/9 e 35/35, CLASSIXPAY 13/13 e 43/43, CONVENS 10/10 e 43/43, CLASSIXQUESTY
10/10 e 43/43, CLASSIXPRESTO 10/10 e 44/44, OFICINA 12/12 e 39/39, IAVENDAI
12/12 e 47/47, WEBNETSHOP 12/12 e 47/47 e APLICOM ENTREGAS 12/12 e 47/47 (1 E2E
real no frontend de cada fatia). O validador `aplicom-back-validar` aprovou o
modelo e as migrações atuais de Core, RCAFácil, CLASSIXMAIL, CLASSIXPAY, CONVENS,
CLASSIXQUESTY, CLASSIXPRESTO, OFICINA, IAVENDAI, WEBNETSHOP e APLICOM ENTREGAS sem
violações; apenas recomendações de `updated_at` em tabelas append-only. O
validador do padrão `APLICOM_V1` apontou 0 violações e 0 regras não verificáveis
nos dez frontends. As duas cópias do
OpenAPI seguem idênticas (SHA-256
`23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`). `npm` global
corrompido nesta máquina foi contornado com npm portátil; ver `GUIA_EXECUCAO.md`.

Revalidação final após a AIDIA-1 em 27/11/2026: cadeia v9 de **87 etapas, 0 falhas** — base 21/21, Core 84/84, Back 6/6, Vision 9/9, AIDIA 8/8 no backend e 10/10 no frontend, além dos dez aplicativos anteriores. Validadores `APLICOM_DADOS_V1` e `APLICOM_V1` aprovados para a AIDIA, auditoria npm com **0 vulnerabilidades nos novos pacotes** e hash do OpenAPI inalterado
(`23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`). Revalidação final após a ERLy-1: cadeia v9 de **94 etapas, 0 falhas**, com ERLy 20/20 no backend e 27/27 no frontend, validadores `APLICOM_DADOS_V1` e `APLICOM_V1` aprovados também para a ERLy e o mesmo hash do OpenAPI.

Revalidação da fatia P2 em 29/11/2026: cadeia v9 de **94 etapas, 0 falhas**, base 23/23, Vision 29/29 e todos os backends e frontends aprovados, com validadores `APLICOM_DADOS_V1` e `APLICOM_V1` sem violações nos doze frontends. As duas cópias do OpenAPI passaram a compartilhar o hash SHA-256 `3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24`; AIDIA-1 e ERLy-1 seguem com frontends congelados e backends alterados somente pela canonização de erros. Detalhes em [`aplicom-vision/COLOR_STUDIO_SPEC.md`](./aplicom-vision/COLOR_STUDIO_SPEC.md).

Revalidação da fatia P3 em 29/11/2026: cadeia v9 de **94 etapas, 0 falhas**, base 23/23, Vision 30/30 e todos os backends e frontends aprovados. Os dez frontends autorizados passaram a oferecer “Pular para o conteúdo” no shell e dicas de preenchimento (`autocomplete`, `inputmode`, `maxlength`) em login/MFA; a varredura de higiene não encontrou `console`, marcadores de pendência, `catch` vazio, CSS inline nem tabelas sem legenda. Nenhum backend, migração, OpenAPI, segredo ou `theme.css` foi alterado; AIDIA-1 e ERLy-1 permanecem com frontends congelados e o OpenAPI mantém o hash da P2.

Revalidação final após as fatias P4, P5 e P6 em 29/11/2026: cadeia v9 de
**94 etapas, 0 falhas**, base 26/26, Vision 30/30 e todos os doze backends e
doze frontends aprovados, com validadores `APLICOM_V1` sem violações. A P4
introduziu o outbox transacional síncrono de `email.send` nos doze backends,
com migração local por app, contrato comum em `@aplicom/base` e chaves de
idempotência preservadas; o teste 503 do IAVENDAI continua intacto. A P5
disponibilizou no RCAFácil a paleta pré-declarada `APC-CUSTOM-RCAFACIL-01`, com
escrita restrita aos escopos `aplicativo`/`usuario` e preferência da empresa
somente leitura. A P6 aplicou a paridade P2/P3 aos frontends de AIDIA e ERLy,
mantendo os bloqueios de homologação. Nenhuma alteração em JWT, OpenAPI,
papéis de banco existentes, provedores externos ou `theme.css`; o OpenAPI
mantém o hash SHA-256
`3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24`. Detalhes em
[`aplicom-vision/COLOR_STUDIO_SPEC.md`](./aplicom-vision/COLOR_STUDIO_SPEC.md).

Varredura, auditoria e vistoria finais em 27/11/2026, antes dos dois passos
críticos: **82 correções aplicadas** (C00–C81) e **0 dívidas abertas**. Foram
removidos quatro módulos órfãos do Core e seus artefatos `dist`, corrigidas
descrições de capacidades `a_homologar`, tornadas idempotentes as migrações do
Core com tabela de controle `aplicom_schema_migrations`, atualizados
`drizzle-orm` 0.45.4, `vitest` 5.1.2 e `happy-dom` 21.0.4 e neutralizado o
`esbuild` aninhado do `drizzle-kit`. `npm audit --audit-level=low` retorna
**0 vulnerabilidades nos pacotes auditados na linha de base**; não há caches `.vite`, logs/temp,
marcadores `TODO/FIXME`, `catch` vazio ou segredos de provedor no frontend.
Revalidação encadeada da linha de base: **80 etapas, 0 falhas**, com o mesmo hash do OpenAPI.
A AIDIA-1 foi concluída e validada depois dessa linha de base (**87 etapas, 0 falhas**),
e a ERLy-1 foi escrita do zero e validada em seguida (**94 etapas, 0 falhas** no
total), com `SPEC.md` e `README.md` revisados para descrever o agente e seu manual
de uso. Nenhum passo crítico permanece pendente. Detalhes em
`GUIA_EXECUCAO.md`, seção 23.
