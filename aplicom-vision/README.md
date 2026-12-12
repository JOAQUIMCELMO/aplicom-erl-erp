# APLICOM Vision

**Design e layout. Nada mais.**

O APLICOM Vision é a autoridade de **configurações pré-definidas e padronizadas**
de design e layout. Ao criar um frontend, o SaaS declara qual padrão escolheu e
a ferramenta informa se a implementação está dentro dele — regra específica para
cada detalhe, sem conhecer negócio.

O catálogo e o serviço APLICOM COLOR STUDIO v1.1 estão especificados em
[`COLOR_STUDIO_SPEC.md`](./COLOR_STUDIO_SPEC.md).

## O que existe aqui

| Artefato | Finalidade |
|---|---|
| `src/design/tokens.ts` | Cores, espaçamento, tipografia, raio, elevação, movimento e camadas |
| `src/design/visual.ts` | Classes visuais (aparência, sem estado) |
| `src/design/regras.ts` | Catálogo de regras por detalhe (cor, tipografia, layout, acessibilidade, fronteira) |
| `src/design/padrao.ts` | Padrão pré-definido `APLICOM_V1`, versionado |
| `src/design/validacao.ts` | `validarUso()`: conformidade do uso observado com o padrão |
| `src/kit/index.ts` | Kit de composição (login, MFA, shell, campos, menu e estados) |
| `src/design/cores/ambientes.ts` | Catálogo homologado v1.1: 51 ambientes, 8 categorias, regra 60/30/10 |
| `src/design/cores/matematica.ts` | Variação escura, contraste WCAG e escolha determinística de texto |
| `src/design/cores/tokens.ts` | Motor: `tokensAmbiente()`, `cssAmbientes()` e cores publicadas |
| `src/layout/grid.ts` | Breakpoints, regiões do shell, densidade |
| `design/theme.css` | Variáveis CSS e aparência dos componentes |
| `design/color-studio.css` | CSS publicado com 51 ambientes × 2 modos (gerado no build) |
| `layout/shell.css` | Shell, colunas, contêiner e responsividade |
| `bin/gerar-theme-tokens.js` | Sincroniza o bloco `:root` de `theme.css` com `designTokens` |
| `bin/gerar-color-studio-css.js` | Gerador do CSS publicado a partir do catálogo compilado |
| `bin/validar.js` | CLI `aplicom-vision-validar` — lê evidência do aplicativo e emite o relatório |
| `tools/gerar-lab.js` | Gera o laboratório com 51 ambientes × 2 modos e as receitas |
| `tools/auditar.js` | Audita 8 larguras, mede overflow/alvo/foco e grava o baseline |
| `lab/` | Laboratório gerado, relatório da auditoria e baselines visuais |

## Como o SaaS declara o padrão

```json
{
  "padrao": "APLICOM_V1",
  "contrasteTexto": 7,
  "estadosBotao": ["normal", "hover", "disabled", "focus-visible"],
  "regioesShell": ["cm-shell__header", "cm-shell__nav", "cm-shell__main", "cm-shell__footer"]
}
```

`focoVisivel` e `movimentoReduzido` continuam aceitos na declaração (a API
`validarUso` os observa), mas a CLI **mede** as duas evidências no CSS
publicado que o aplicativo importa: `:focus-visible` com `outline` e
`@media (prefers-reduced-motion: reduce)`. Uma declaração não ativa o que o
CSS não entrega.

```ts
import {
  PADRAO_APLICOM_V1, validarUso,
} from '@aplicom/vision';

const relatorio = validarUso(declaracao, PADRAO_APLICOM_V1);
// { conforme, violacoes, naoVerificaveis, totalRegras }
```

```powershell
npm run build
npx aplicom-vision-validar caminho/do/frontend
```

### Evidência que o verificador aceita

- cores literais no aplicativo e nos CSS do padrão efetivamente importados
  (`@aplicom/vision/design/theme.css`, `/design/color-studio.css` e
  `/layout/shell.css`);
- classes literais em `class="..."`;
- referências publicadas em qualquer ponto do código, inclusive dentro de
  interpolação: `visual.*`, `layout.*`, `shellRegions.*` e `densities.*`.

`#fff`, `#ffffff` e `rgb(255, 255, 255)` são a mesma cor; `rgba(22, 32, 44, 0.08)`
é a cor `#16202c` com alfa. O verificador não inventa classe: `visual.inexistente`
é uma violação. Uma lista vazia permanece **ausência de observação**, nunca
aprovação.

Violações de severidade `obrigatoria` encerram com código 1. Recomendações são
informadas, mas não bloqueiam. Regras sem observação são listadas como
**não verificáveis** — nunca são presumidas como aprovadas.

## APLICOM COLOR STUDIO — v1.1

O COLOR STUDIO é o **serviço central de identidade cromática publicado por este
pacote**. Homologa 51 ambientes em 8 categorias, com composição 60 % principal /
30 % secundária / 10 % impacto. Nenhum ambiente altera estrutura, componente ou
funcionalidade: ele apenas troca variáveis CSS.

```ts
import { AMBIENTES, COLOR_STUDIO_VERSION, tokensAmbiente } from '@aplicom/vision';

const tokens = tokensAmbiente('APC-COLOR-001', 'escuro');
// { principal, secundaria, impacto, texto, textoMuted, borda, contrasteTexto }
```

```html
<link rel="stylesheet" href="@aplicom/vision/design/theme.css">
<link rel="stylesheet" href="@aplicom/vision/layout/shell.css">
<link rel="stylesheet" href="@aplicom/vision/design/color-studio.css">
<div data-apc-ambiente="APC-COLOR-001" data-apc-modo="escuro"> ... </div>
```

- `--apc-principal`, `--apc-secundaria` e `--apc-impacto` são as três cores do
  ambiente; os componentes existentes continuam consumindo `--cm-*` e são
  redirecionados para elas, sem novas classes e sem CSS local.
- Texto, texto secundário e borda são escolhidos por contraste WCAG sobre a
  superfície predominante. `medirContrastesColorStudio()` mede os 11 pares
  renderizados em cada um dos 102 blocos (51 ambientes × 2 modos) e
  `cssAmbientes()` falha se algum par estiver abaixo do mínimo; o validador do
  pacote repete a medição.
- Cada contexto de leitura usa o par medido para seu próprio fundo: principal,
  secundária, impacto ou `--cm-info-soft`. O foco também é medido por superfície,
  pois um único indicador não atende fundos claros e escuros do mesmo ambiente.
- Tokens semânticos (`success`, `warning`, `danger`, `info`) **não são
  sobrescritos**. O `theme.css` mantém a paleta canônica azul e gera o bloco
  `:root` a partir de `designTokens`; a paleta quente vive apenas no
  `APC-COLOR-051`, publicado no CSS do COLOR STUDIO.
- Modo escuro é variação determinística do mesmo ambiente: a cor de impacto
  permanece intacta.

### Kit de composição

`@aplicom/vision/kit` entrega funções puras de markup: login, MFA, shell,
cartão, campo, botão, badge, seletor de ambiente, menu e estados de tela. O
aplicativo fornece rótulos e conteúdo; o kit fornece a forma e escapa toda
saída dinâmica.

```ts
import { campo, renderLogin } from '@aplicom/vision/kit';

const html = renderLogin({
  titulo: 'APLICOM MEUAPP',
  campos: [
    campo('email', 'E-mail', 'email', { autocomplete: 'username' }),
    campo('password', 'Senha', 'password', { autocomplete: 'current-password' }),
  ].join(''),
});
```

O kit não conhece tenant, credencial, API nem regra de negócio.

### Estados e interação

O CSS publicado cobre o ciclo completo sem JavaScript no pacote:

- botão com normal, `hover`, `active`, `disabled` e `:focus-visible`;
- `hover` somente em `(hover: hover) and (pointer: fine)`, para não grudar em
  toque;
- `vazio`, `carregando`, `esqueleto`, erro de campo e alertas de sucesso/aviso;
- tabela densa com cabeçalho fixo, zebra, linha `aria-selected` e números
  tabulares (`cm-numero`);
- menu com `cm-menu-anchor`, `role="menu"` e itens de 44 px; o aplicativo
  controla `hidden`, `aria-expanded` e o teclado;
- alvo mínimo de 44 px em `(pointer: coarse)`;
- `cm-scroll-smooth` é opt-in e só vale em `prefers-reduced-motion:
  no-preference`; o bloco `reduce` zera animações e transições;
- sem `cursor` customizado, sem sombra de terceiros e sem movimento automático.

Markup de menu:

```ts
import { menu } from '@aplicom/vision/kit';

const acoes = menu({
  id: 'menu-conta',
  rotulo: 'Ações da conta',
  acao: 'abrir-menu',
  rotuloBotao: 'Ações',
  itens: [{ acao: 'sair', rotulo: 'Sair' }],
});
```

### Laboratório e auditoria

O laboratório renderiza **51 ambientes × 2 modos** e as quatro receitas de tela
(lista, detalhe, formulário e painel):

```bash
npm run build
npm run lab
npx playwright install chromium   # uma vez, ou use --canal chrome
npm run auditar                    # Chrome local + baseline em lab/baseline
```

`tools/auditar.js` abre a página em **8 larguras** (320 a 1920), mede overflow
horizontal, alvo de 44 px em toque, foco visível e erros de console. O
resultado fica em `lab/auditoria.json`; os baselines visuais de 360, 768 e
1280 px ficam em `lab/baseline/`.

```bash
node tools/auditar.js --url http://localhost:4173 --larguras 360,768,1280
node tools/auditar.js --canal chrome --baseline
```

A CI instala o Chromium, gera o laboratório e roda a auditoria antes do
validador.

### Paletas personalizadas

O mesmo motor aceita três cores informadas pelo aplicativo consumidor, sem
persistir nada no Vision:

```ts
import { cssPaletaPersonalizada, validarPaletaPersonalizada } from '@aplicom/vision';

const cores = { principal: '#14243A', secundaria: '#E9E0CC', impacto: '#C69A35' };
validarPaletaPersonalizada(cores); // { valida: true, problemas: [] }
const css = cssPaletaPersonalizada('APC-CUSTOM-EQUIPE', cores, 'escuro');
```

Ids seguem `APC-CUSTOM-` seguido de até 32 caracteres `A-Z`, `0-9`, `_` ou `-`.
O consumidor declara as cores usadas em `coresPersonalizadas` no
`aplicom-vision.config.json`; sem essa declaração, `CX-COR-001` reprova a cor.

- Catálogo, identificadores, tokens, CSS e validação pertencem ao Vision.
  Preferências por usuário, empresa ou aplicativo, favoritos e permissões são
  persistidos pelo **aplicativo consumidor**, que já possui contexto de tenant —
  usando os ids publicados `APC-COLOR-001` a `APC-COLOR-051`. Nenhum estado entra
  neste pacote. O RCAFácil é a referência implementada e os outros nove
  aplicativos elegíveis replicaram o mesmo padrão: seletor no cabeçalho,
  persistência no backend e resolução aplicativo > empresa > usuário > padrão.
  AIDIA e ERLy seguem como fatias fechadas.

O CSS é gerado no build (`npm run build`) e conferido por `npm run validar`: as
cores publicadas passam a compor a paleta aceita pela regra `CX-COR-001`.

## O que NÃO existe aqui

| Ausente | Onde fica |
|---|---|
| Registro de capacidades | APLICOM Core |
| Conectores e segredos | APLICOM Core |
| Permissões e planos | APLICOM Core |
| Classificação e promoção | APLICOM Core |
| Orquestração de execução | APLICOM Core |
| Regra de negócio específica | Backend do aplicativo |
| Dado de tenant, credencial ou chamada de API | Nenhum lugar do pacote |

> Se algum dia este pacote precisar de `tenant_id`, a fronteira foi rompida.

