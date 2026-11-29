# Design

Artefatos visuais publicados do APLICOM Vision. **Design e layout. Nada mais.**

| Artefato | Conteúdo |
|---|---|
| `src/design/tokens.ts` | Cores, espaçamento, tipografia, raio e elevação |
| `src/design/visual.ts` | Nomes de classes dos componentes visuais |
| `src/design/regras.ts` | Regras por detalhe, com parâmetros legíveis por máquina |
| `src/design/padrao.ts` | Configuração pré-definida `APLICOM_V1` |
| `src/design/validacao.ts` | Conferência de conformidade do uso declarado |
| `src/design/cores/ambientes.ts` | Catálogo COLOR STUDIO v1.0: 50 ambientes e 8 categorias |
| `src/design/cores/matematica.ts` | Contraste WCAG e variação determinística do modo escuro |
| `src/design/cores/tokens.ts` | Tokens de cada ambiente/modo e geração do CSS publicado |
| `theme.css` | Variáveis CSS e aparência dos componentes |
| `color-studio.css` | 50 ambientes × claro/escuro, gerado no build |

Importação:

```ts
import {
  designTokens, visual, PADRAO_APLICOM_V1, validarUso, tokensAmbiente,
} from '@aplicom/vision';
import '@aplicom/vision/design/theme.css';
import '@aplicom/vision/design/color-studio.css';
```

O COLOR STUDIO troca apenas variáveis: use `data-apc-ambiente` e
`data-apc-modo` no contêiner. Tokens semânticos permanecem intactos e nenhum
estado de tenant entra no pacote.

Exemplos de regras publicadas: paleta permitida (`CX-COR-001`), contraste
mínimo de 4,5:1 (`CX-COR-002`), escala de espaçamento (`CX-ESP-001`), classes
publicadas com prefixo `cm-` (`CX-COMP-001`), ausência de estilo inline (`CX-COMP-003`),
foco visível (`CX-ACE-001`) e respeito a movimento reduzido (`CX-ACE-002`).

Escopo permitido: tokens de cor/espaçamento/tipografia/raio, biblioteca de
componentes visuais sem estado de negócio, protocolos de acessibilidade e
contraste, variantes de tema, verificação de conformidade visual.

Escopo proibido: autenticação, autorização, dados de tenant, chamadas de API,
registro, classificação, conectores, planos e orquestração.
