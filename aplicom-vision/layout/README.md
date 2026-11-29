# Layout

Composição de telas publicada pelo APLICOM Vision. **Design e layout. Nada mais.**

| Artefato | Conteúdo |
|---|---|
| `src/layout/grid.ts` | Breakpoints, regiões do shell, densidade e classes de grid |
| `shell.css` | Shell, colunas, contêiner e responsividade |

Importação:

```ts
import { layout, shellRegions, breakpoints } from '@aplicom/vision';
import '@aplicom/vision/layout/shell.css';
```

Regras de layout do padrão `APLICOM_V1`:

- `CX-LAY-001` — shell com cabeçalho, navegação, conteúdo e rodapé;
- `CX-LAY-002` — somente os breakpoints 640, 768, 1024 e 1280 px;
- `CX-LAY-003` — densidades confortável e compacta (recomendação).

Escopo permitido: grids e breakpoints, estrutura de cabeçalho, navegação,
conteúdo e rodapé, padrões de densidade e hierarquia visual, composições
responsivas de componentes de design.

Escopo proibido: qualquer dado, regra, permissão, integração ou comportamento
de domínio.
