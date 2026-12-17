# APLICOM COLOR STUDIO — Especificação v1.1

**Status:** homologado em 28/11/2026.
**Localização:** serviço central publicado por `aplicom-vision/` (antigo CLASSIXMATRIX).
**Fronteira:** design e layout. Nada mais. Nenhum estado de tenant entra neste pacote.

---

## 1. Objetivo

Centralizar e distribuir a identidade cromática do ecossistema E R L TECNOLOGIAS.
O usuário troca o ambiente visual de um aplicativo **sem alterar estrutura,
componentes ou funcionalidades**. A regra 60/30/10 orienta a distribuição
visual; não é medição de área em pixels.

## 2. Decisões homologadas

| Item | Decisão |
|---|---|
| Catálogo inicial | 51 ambientes, identificadores `APC-COLOR-001` a `APC-COLOR-051` |
| Classificação | 8 categorias: Clássico (7), Moderno (7), Futurista (7), Tecnológico (7), Minimalista (6), Contemporâneo (7), Realista (5), Imperativo (5) |
| Ambiente Aplicom | `APC-COLOR-051` concentra a paleta quente; o `theme.css` padrão continua azul |
| Composição | 60 % principal, 30 % secundária, 10 % impacto, com HEX próprio |
| Modos | claro e escuro, como variações determinísticas do mesmo ambiente |
| Aplicação | universal; todos os aplicativos consomem o mesmo serviço |
| Personalização | permitida, com tokens semânticos preservados |
| Preferências | por usuário, empresa e aplicativo |
| Administração | centralizada no catálogo publicado |
| Expansão | novos ambientes sem alterar aplicativos existentes |
| Etiquetas | Premium, Executivo, Inteligente, Sustentável, Luxuoso, Alta performance, Criativo, Corporativo, Exclusivo, Alta conversão — apenas pesquisa, nunca novas paletas |
| Identidade institucional | E R L TECNOLOGIAS permanece independente das paletas dos clientes |

## 3. Arquitetura e fronteiras

O antigo CLASSIXMATRIX é hoje `aplicom-vision/`. O COLOR STUDIO **fica dentro
dele**, como serviço de aparência publicado. Os demais aplicativos consomem o
serviço; nenhum aplicativo importa código de outro aplicativo.

| Responsabilidade | Onde fica | Estado |
|---|---|---|
| Catálogo imutável, ids, regra 60/30/10 | `src/design/cores/ambientes.ts` | Implementado |
| Contraste WCAG, variação escura, texto legível | `src/design/cores/matematica.ts` | Implementado |
| Tokens por ambiente/modo, CSS publicado | `src/design/cores/tokens.ts` | Implementado |
| CSS dos 51 ambientes × 2 modos | `design/color-studio.css` | Gerado no build |
| Validação da paleta aceita | `src/design/regras.ts`, `bin/validar.js` | Implementado |
| Paletas personalizadas | `src/design/cores/personalizadas.ts` | Implementado |
| Persistência de preferência, favoritos e permissão | Aplicativo consumidor (já possui `tenant_id`) | Fora do Vision |
| API HTTP, autenticação e orquestração | APLICOM Core / backend do aplicativo | Fora do Vision |

**Regra de ouro:** se este pacote precisar de `tenant_id`, a fronteira foi rompida.
A integração é feita por funções publicadas e CSS publicado, não por endpoint.

## 4. Modelo de dados publicado

Cada ambiente é um registro imutável e versionado:

```json
{
  "id": "APC-COLOR-001",
  "nome": "Imperial",
  "categoria": "Clássico",
  "descricao": "Elegância, tradição, confiança e sofisticação.",
  "regra": {
    "principal": { "proporcao": 60, "hex": "#14243A" },
    "secundaria": { "proporcao": 30, "hex": "#E9E0CC" },
    "impacto": { "proporcao": 10, "hex": "#C69A35" }
  },
  "modos": ["claro", "escuro"],
  "ativo": true,
  "versao": 1
}
```

Não há tabela, migração ou RLS no Vision. O `id` publicado é a chave que o
aplicativo consumidor persiste na sua própria preferência.

## 5. Sistema de tokens

### 5.1 Tokens do ambiente

| Token | Origem |
|---|---|
| `--apc-principal` | 60 % do ambiente no modo escolhido |
| `--apc-secundaria` | 30 % do ambiente no modo escolhido |
| `--apc-impacto` | 10 % do ambiente, **inalterado nos dois modos** |
| `--cm-surface`, `--cm-surface-muted` | Redirecionam para principal e secundária |
| `--cm-primary`, `--cm-primary-strong` | Redirecionam para impacto |
| `--cm-text`, `--cm-text-muted`, `--cm-border` | Escolhidos por contraste WCAG sobre a superfície predominante |

### 5.2 Tokens preservados

`--cm-success`, `--cm-success-soft`, `--cm-warning`, `--cm-warning-soft`,
`--cm-danger`, `--cm-danger-soft` e `--cm-info-soft` **nunca** são sobrescritos.
Sucesso, alerta, erro e informação mantêm o mesmo significado em qualquer
ambiente.

### 5.3 Modo escuro

`varianteEscura()` é determinística: cores claras escurecem de forma acentuada,
cores já escuras escurecem de forma suave; impacto permanece intacto. Não há nova
paleta nem registro adicional para o modo escuro.

### 5.4 Paletas personalizadas

`validarPaletaPersonalizada()` exige HEX de seis dígitos nas três cores e
contraste de 4,5:1 para o texto sobre a principal no modo escolhido.
`tokensPersonalizados()` e `cssPaletaPersonalizada()` usam o mesmo motor dos
ambientes oficiais. O id deve seguir `APC-CUSTOM-[A-Z0-9_-]{1,32}`.

O consumidor declara as cores efetivamente usadas em
`coresPersonalizadas` no `aplicom-vision.config.json`. Sem declaração,
`CX-COR-001` reprova a cor — nenhuma cor aparece por acidente. O Vision não
guarda a paleta, o id nem a preferência.

## 6. Motor de aplicação

```ts
import { tokensAmbiente, cssAmbientes } from '@aplicom/vision';

const tokens = tokensAmbiente('APC-COLOR-023', 'escuro');
const css = cssAmbientes();
```

```html
<link rel="stylesheet" href="@aplicom/vision/design/theme.css">
<link rel="stylesheet" href="@aplicom/vision/design/color-studio.css">
<div data-apc-ambiente="APC-COLOR-023" data-apc-modo="escuro"> ... </div>
```

Os componentes continuam usando `--cm-*`; o COLOR STUDIO apenas redireciona as
variáveis. Nenhuma classe nova, nenhum CSS local no aplicativo e nenhum estilo
inline.

## 7. Hierarquia de preferência

Quando o aplicativo consumidor resolve o ambiente ativo:

**aplicativo > empresa > usuário > padrão oficial**

O padrão oficial é o `APLICOM_V1` original, com os tokens de `theme.css` e sem
`data-apc-ambiente`, até o consumidor declarar outra escolha. A precedência é
responsabilidade do aplicativo, pois é ele que possui contexto de usuário e
empresa.

## 8. Níveis de ambiente

1. **Oficiais:** os 51 ambientes homologados nesta especificação.
2. **Personalizados:** criação e edição pelo usuário, usando os tokens
   publicados; a persistência fica no aplicativo consumidor.
3. **Identidade corporativa:** definida pelo administrador da empresa, com
   restrição de alteração individual também no aplicativo consumidor.

Níveis 2 e 3 não criam state no Vision e não alteram o catálogo homologado.

## 9. Acessibilidade

- `contraste()` calcula a razão WCAG entre duas cores.
- `contrasteTexto()` devolve a razão efetiva da cor de texto escolhida.
- A regra `CX-COR-002` exige 4,5:1 para texto normal e 3:1 para texto grande.
- As cores publicadas passam a integrar a lista aceita por `CX-COR-001`.
- O aplicativo declara o contraste medido em
  `aplicom-vision.config.json`; valores vazios permanecem **não verificáveis**,
  nunca aprovados por presunção.
- O catálogo não depende da declaração: `medirContrastesColorStudio()` mede
  texto/principal, texto/secundária, texto/impacto, texto/impacto-forte,
  texto/info-soft, os pares secundários e o foco de cada superfície nos 102
  blocos. `cssAmbientes()` e `npm run validar` reprovam qualquer par abaixo de
  4,5:1 (texto normal, texto secundário e hover da ação) ou 3:1 (foco).

## 10. Requisitos funcionais

| ID | Requisito | Situação |
|---|---|---|
| RF-CS-001 | Catalogar 51 ambientes em 8 categorias | Implementado |
| RF-CS-002 | Aplicar regra 60/30/10 com HEX próprio | Implementado |
| RF-CS-003 | Pré-visualizar e selecionar ambiente | Implementado nos 10 consumidores (seletor + `data-apc-*`) |
| RF-CS-004 | Aplicar o mesmo ambiente em todos os aplicativos | Por consumidor, via id publicado; persistência de referência nos 10 apps |
| RF-CS-005 | Personalizar as três cores | Implementado: `validarPaletaPersonalizada()`, `tokensPersonalizados()` e `cssPaletaPersonalizada()`; persistência no consumidor |
| RF-CS-006 | Salvar favorito | Ainda no aplicativo consumidor |
| RF-CS-007 | Criar ambiente | Ainda no aplicativo consumidor |
| RF-CS-008 | Restaurar padrão | Implementado nos 10 consumidores (`DELETE`/`ambiente: null`) |
| RF-CS-009 | Modos claro e escuro | Implementado |
| RF-CS-010 | Contraste inteligente | Implementado em `matematica.ts` |
| RF-CS-011 | Perfil por aplicativo | Resolução implementada nos 10 consumidores: aplicativo > empresa > usuário > padrão |
| RF-CS-012 | Preservar cores semânticas | Implementado |
| RF-CS-013 | Expandir sem alterar aplicativos | Implementado via catálogo publicado |

## 11. Validação da fatia 1

- `aplicom-vision`: build aprovado, 18/18 testes, validador com **0 violações**.
- Cadeia oficial: **94 etapas, 0 falhas**.
- OpenAPI inalterado: `23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`.
- Nenhum aplicativo existente passou a importar CSS local, e nenhum backend ou
  contrato foi modificado.

## 12. Consumo de referência no RCAFácil

O RCAFácil persiste a preferência em `visual_preferences` (RLS por tenant), com
rotas `GET`/`PUT`/`DELETE /api/v1/rcafacil/visual-preferences`. O seletor do
cabeçalho usa os ids publicados e aplica `data-apc-ambiente` / `data-apc-modo`
na casca do shell. Tokens de pessoa gravam no escopo `usuario`; tokens de
máquina gravam no escopo `aplicativo`. O escopo `empresa` participa da resolução
hierárquica, mas não é gravável por estes tokens. Nenhum Core, OpenAPI ou CSS
local foi alterado.

## 13. Validação das fatias 2 e 3

- `aplicom-vision`: build aprovado, 23/23 testes, validador com **0 violações**.
- RCAFácil backend: build aprovado e 11/11 testes, incluindo hierarquia e
  isolamento de tenants.
- RCAFácil frontend: typecheck, build, 31/31 testes e validador com
  **0 violações** e 3 CSS publicados importados.
- Cadeia oficial e hash do OpenAPI conferidos após as alterações.

## 14. Replicação nos demais consumidores

A replicação cobriu os nove aplicativos elegíveis — `classixmail`, `classixpay`,
`convens`, `classixquesty`, `classixpresto`, `oficina`, `iavendai`, `webnetshop`
e `entregas`. AIDIA-1 e ERLy-1 permanecem fatias fechadas e não foram alteradas.

Cada aplicativo passou a ter:

- tabela `visual_preferences` com RLS `ENABLE`/`FORCE`, política `p_tenant` e
  `GRANT` para a role do app, sem `BYPASSRLS`;
- domínio de resolução **aplicativo > empresa > usuário > padrão oficial**;
- rotas `GET`, `PUT` e `DELETE /api/v1/<app>/visual-preferences`, com tenant,
  aplicativo e sujeito vindos do token;
- terceiro CSS publicado do Vision importado no `main.ts`, seletor de 51
  ambientes e modos claro/escuro no cabeçalho, e atributos
  `data-apc-ambiente` / `data-apc-modo` na casca do shell;
- nenhum CSS local, nenhum estado no Vision e nenhuma alteração de Core,
  OpenAPI ou contratos existentes.

Nos aplicativos que rejeitam tokens de máquina, o escopo `aplicativo` existe no
domínio por compatibilidade, mas a gravação efetiva ocorre apenas no escopo
`usuario`. Nada nessa replicação alterou a política de autenticação desses apps.

## 15. Validação da replicação

- Cadeia oficial: **94 etapas, 0 falhas**.
- OpenAPI inalterado: `23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`.
- Todos os 10 consumidores (RCAFácil + 9 replicados) com validador Vision
  **0 violações** e 3 CSS publicados importados.
- Backends dos 9 apps com builds e suítes E2E aprovados no cluster isolado;
  bootstrap confirmou `BYPASSRLS` desativado nas roles.

## 16. Fatia P0 — auditoria, gate e contraste renderizado

- Gate do pipeline: `validar-cadeia-v9.ps1` passa a usar
  `$ErrorActionPreference = 'Stop'`, registra os validadores de modelo no log,
  trata divergência do hash do OpenAPI como falha e termina com
  `exit $falhas.Count`. Antes, códigos de saída eram capturados e ignorados.
- Contraste: `--cm-text` deixou de ser calculado apenas contra a principal e
  reaplicado sobre a secundária; `--cm-info-soft` passou a ter texto próprio;
  `--cm-on-primary` é derivado da impacto; `--cm-focus` é medido por superfície
  (principal, secundária, impacto e info-soft).
- Texto usa par extremo preto/branco quando os tons brandos não atingem 4,5:1;
  texto secundário usa o tom brando quando atinge 3:1 e reforça quando não.
- Nenhuma alteração em `theme.css`, `shell.css`, AIDIA-1, ERLy-1, Core,
  OpenAPI, contratos, bancos ou migrações.
- `aplicom-vision`: build aprovado, **25/25 testes**, validador com
  **0 violações** e 3 CSS publicados.
- Cadeia oficial: **94 etapas, 0 falhas**; OpenAPI inalterado:
  `23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`.

## 17. Fatia P1 — transações e efeitos externos

- **Conexão única:** `convens/listarPedidos()` substituiu `Promise.all` sobre a
  mesma transação por leitura sequencial. Uma sessão PostgreSQL executa uma
  consulta por vez; o padrão anterior intercalava as buscas de itens.
- **Efeito externo após commit:** `webnetshop/finalizarCheckout()` e
  `entregas/iniciarRota()` persistem pedido/saída e só depois chamam
  `email.send`; a notificação com `execution_id`/`trace_id` é gravada em
  transação curta posterior. Nenhum aviso descreve uma operação não commitada.
  As demais nove chamadas de e-mail permanecem com a chave determinística e o
  pré-commit validado (o teste do IAVENDAI exige 503 sem mudança de estado).
- **Core:** o publicador do outbox (`outbox.worker.ts`) fazia HTTP dentro de
  `tenantDb`, contrariando o comentário "entrega depois do commit". A entrega
  agora acontece fora da transação; somente o resultado da tentativa volta ao
  banco. O suspeito de MFA/token aninhado foi verificado e é **falso positivo**:
  a leitura do usuário, a verificação TOTP, a emissão e a revogação ocorrem em
  transações separadas e sequenciais. Conectores executam dentro da transação
  de execução, mas hoje apenas `demo_echo` é registrado (sem rede); qualquer
  conector com efeito externo precisará ser movido para fora antes de ser
  homologado.
- **Métricas e fechamentos:** metas passam a reconhecer `closed_won` pela data
  do histórico de etapas, não pela criação da oportunidade, e contam cada
  oportunidade uma única vez. Fechamento e reabertura do CLASSIXPRESTO travam a
  linha e validam o estado; uma exceção antiga não libera um período fechado
  novamente. Testes de regressão cobrem os dois casos.
- **Orquestração e documentação:** `GUIA_EXECUCAO.md` passou a usar
  PostgreSQL 17 e a porta vigente `55432` em todos os exemplos;
  `preparar-banco-replicacao.ps1` declara explicitamente que cobre só os 9 apps
  replicados (Core, RCAFácil, AIDIA e ERLy são preparados pelo guia).
- Nenhuma alteração em AIDIA-1, ERLy-1, OpenAPI, contratos, migrações ou CSS.
- Cadeia oficial: **94 etapas, 0 falhas**; OpenAPI inalterado:
  `23C69B8156B0047A9147C30A6D1AEE73C02E6060A11A36F58D7F00730CD2F2AE`.

## 18. Fatia P2 — acessibilidade estrutural e contratos

- **Acessibilidade nos 10 aplicativos elegíveis:** RCAFácil, CLASSIXMAIL,
  CLASSIXPAY, CONVENS, CLASSIXQUESTY, CLASSIXPRESTO, OFICINA, IAVENDAI,
  WEBNETSHOP e ENTREGAS passaram a receber `avisoTela(mensagem)` no login e no
  MFA, com `estado.mensagem` repassado pelo `desenhar()`. O foco é restaurado
  depois de cada `innerHTML`: alerta visível, controle equivalente ou `h1`.
  AIDIA-1 e ERLy-1 permaneceram congelados quanto a frontends, por decisão
  expressa; seus backends receberam somente a canonização de erros autorizada.
- **Estrutura semântica:** o helper `cartao()` dos 10 aplicativos passou a usar
  `h2`; as 87 tabelas desses aplicativos receberam `<caption>` e
  `<th scope="col">`. As legendas
  descrevem o cartão e os cabeçalhos reais da própria tabela. O `<th></th>` vazio
  do RCAFácil virou `<th scope="col">Ações</th>`. Testes de regressão verificam
  mensagem de login/MFA, `h2`, legenda e escopo de coluna nos 10 frontends.
- **Catálogo de erros:** 19 códigos de regra de negócio antes locais foram
  publicados em `ERROR_CODES`, `HTTP_STATUS_BY_ERROR`, `MESSAGES_PT_BR` e
  `RETRYABLE`. Os 7 backends que faziam cast para `ErrorCode` agora usam o tipo
  canônico diretamente; o `enum` do OpenAPI foi ampliado e o hash atualizado.
- **Capacidade:** `moderation.check` entrou no catálogo universal como
  `a_homologar`, eliminando a divergência com o ERLy, que continua fail-closed.
- **Validação de entrada:** IAVENDAI e WEBNETSHOP passam a recusar no cliente
  `parentId`/`categoryId` que não sejam UUID antes de chamar o backend,
  preservando os schemas Zod e as colunas `uuid`.
- **Mensagens:** CLASSIXPRESTO e OFICINA trocaram, nas mensagens de erro, código
  técnico e rastro por mensagens seguras por código. `ehConflitoDeAgenda` só reconhece
  `SCHEDULE_CONFLICT`, sem regex ampla que confundisse placa duplicada com
  conflito de agenda.
- **OpenAPI:** removida a promessa de `202`, example de sucesso passou a incluir
  `execution_id`, `idempotency_key`/`trace_id` receberam os mesmos limites do
  contrato Zod, `info.description` declarou que auth/JWKS/health não fazem parte
  do documento e as duas cópias voltaram a ter hash idêntico.
- **Documentação e estabilidade:** READMEs de backend ganharam inventário de
  rotas; `GUIA_EXECUCAO.md` agora confere as quatro roles e o CLASSIXPRESTO
  trata igualdade de timestamp entre reabertura e refechamento como período
  bloqueado. Conexões/efeitos externos, migrações e `theme.css` não foram
  alterados.
- Cadeia oficial: **94 etapas, 0 falhas**; OpenAPI com hash
  `3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24` nas duas cópias.

## 19. Fatia P3 — pule para conteúdo e dicas de preenchimento

> Registro histórico: “doze frontends/backends” nas fatias P2–P4 inclui a AIDIA
> como aplicativo da época e não incluía Clinic. Hoje o catálogo também tem 12
> aplicativos, mas com AIDIA como quinto serviço universal e APLICOM CLINIC como
> 12º app registrado, sem implementação nesta fatia.

- **Navegação:** os dez frontends autorizados passaram a expor, como primeiro
  elemento do shell, o link “Pular para o conteúdo”, com destino `id="conteudo"`
  no `<main>`. A classe `cm-skip-link` foi publicada pelo APLICOM Vision em
  `layout/shell.css`, sem estilo inline e sem alteração em `theme.css`.
- **Formulários:** login e MFA declaram `autocomplete="username"`,
  `autocomplete="current-password"`, `autocomplete="off"` no identificador da
  empresa e `autocomplete="one-time-code"`, `inputmode="numeric"`,
  `maxlength="6"` no código. O frontend não grava, envia nem infere valores.
- **Verificação:** regressões unitárias nos dez apps e no Vision; validador
  `APLICOM_V1` segue com 0 violações nos doze frontends. AIDIA-1 e ERLy-1
  permanecem com frontends congelados. Nenhum backend, migração, OpenAPI ou
  segredo foi alterado.
- Cadeia oficial: **94 etapas, 0 falhas**; OpenAPI inalterado com hash
  `3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24` nas duas cópias.

## 20. Fatia P4 — outbox transacional síncrono de `email.send`

- **Decisão:** o efeito externo é registrado em tabela local `email_outbox`
  **antes** da publicação e executado no mesmo request. Falha do Core marca a
  linha como `falhou` e propaga o erro, preservando o estado de negócio
  (fail-closed). Não há dispatcher assíncrono nem mudança de contrato de
  resposta.
- **Contrato comum:** `@aplicom/base` passou a exportar
  `OUTBOX_EMAIL_EVENTO`, `OUTBOX_EMAIL_STATUS`, `chaveOutboxEmail`,
  `criarRegistroOutboxEmail`, `registroPublicado`, `registroFalhado` e
  `ExecucaoEmail`, com teste unitário dedicado na base.
- **Aplicação:** todos os doze backends receberam migração versionada com RLS
  `ENABLE`/`FORCE`, policy `p_tenant` e `GRANT` somente à role de runtime do
  app; o helper local `publicarEmailComOutbox` preserva as chaves de
  idempotência legadas de cada fluxo e a ordem P1 dos envios pós-commit.
- **Preservação:** o teste E2E do IAVENDAI que exige `503`, período aberto,
  sem notificação e sem `executions` permaneceu intacto. Cada E2E de envio
  passou a conferir a linha `publicado` no outbox.
- Cadeia oficial: **94 etapas, 0 falhas**; OpenAPI inalterado com hash
  `3E86111548B18559D8F545E962F17E1A7928422A1905FC9B5C24` nas duas cópias.

## 21. Fatia P5 — COLOR STUDIO segura mínima no RCAFácil

- **Paleta pré-declarada:** `APC-CUSTOM-RCAFACIL-01` é um alias homologado de
  `APC-COLOR-050`; as três cores são declaradas em
  `rcafacil/frontend/aplicom-vision.config.json`. O frontend publica o alias
  no seletor e traduz para o ambiente oficial nos atributos
  `data-apc-ambiente`/`data-apc-paleta`, sem CSS dinâmico, CSS local, segredo
  ou chamada externa.
- **Escrita:** continua restrita aos escopos `aplicativo` e `usuario` nas
  tabelas `visual_preferences` já existentes. A preferência da empresa é
  exibida como origem **somente leitura** nesta tela; a precedência segue
  `aplicativo > empresa > usuário > padrão oficial`.
- **Limites:** nenhuma alteração em JWT, OpenAPI, papéis de banco, migração de
  preferências, `theme.css`, estado no Vision ou capacidade de IA. O backend
  valida o alias com a mesma lista do frontend, e um id não homologado é
  recusado com `INVALID_REQUEST`.
- Cadeia oficial: **94 etapas, 0 falhas**; `APLICOM_V1` com 0 violações no
  RCAFácil; OpenAPI inalterado com o mesmo hash da P4.

## 22. Fatia P6 — paridade de AIDIA-1 e ERLy-1

- Os frontends de AIDIA e ERLy receberam a paridade P2/P3: mensagens visíveis
  e anunciadas em login/MFA, foco restaurado após `innerHTML`, tabelas com
  `<caption>` e `th scope="col"`, títulos de cartão em `h2`, link
  “Pular para o conteúdo” para `#conteudo` e dicas de preenchimento
  (`autocomplete`, `inputmode`, `maxlength`).
- Backends permaneceram como após a canonização da P2, com os bloqueios de
  homologação e o fail-closed intactos. AIDIA: 13/13 testes; ERLy: 18 testes
  unitários aprovados; validadores `APLICOM_V1` sem violações nos dois apps.
- Cadeia oficial: **94 etapas, 0 falhas**; OpenAPI inalterado.

## 23. Próximas fatias (a autorizar)

1. Administração da preferência de empresa por papel autorizado, com contrato
   e homologação próprios.
2. Recuperação automática de eventos do outbox que ficaram `pendente` ou
   `falhou`, sem alterar os contratos atuais.
3. Novas paletas personalizadas somente com declaração prévia no config do
   Vision e aprovação do padrão `APLICOM_V1`.
