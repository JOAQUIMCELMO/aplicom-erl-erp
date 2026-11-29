import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { medirAcessibilidadeCss, visual } from '../src/index.js';

describe('evidência estrutural de acessibilidade', () => {
  it('não inventa foco nem movimento reduzido quando o CSS não traz evidência', () => {
    expect(medirAcessibilidadeCss([])).toEqual({
      focoVisivel: false,
      movimentoReduzido: false,
    });
    expect(medirAcessibilidadeCss([':focus { color: red; }'])).toEqual({
      focoVisivel: false,
      movimentoReduzido: false,
    });
  });

  it('reconhece outline em :focus-visible e a media query de movimento reduzido', () => {
    const css = `
      :focus-visible { outline: 3px solid var(--cm-focus); }
      @media (prefers-reduced-motion: reduce) { * { animation: none; } }
    `;
    expect(medirAcessibilidadeCss([css])).toEqual({
      focoVisivel: true,
      movimentoReduzido: true,
    });
  });

  it('ignora comentários: documento descrevendo o padrão não é evidência', () => {
    const css = '/* :focus-visible { outline: 0; } @media (prefers-reduced-motion: reduce) {} */';
    expect(medirAcessibilidadeCss([css])).toEqual({
      focoVisivel: false,
      movimentoReduzido: false,
    });
  });

  it('o CSS publicado do APLICOM_V1 traz as duas evidências', () => {
    const theme = fileURLToPath(new URL('../design/theme.css', import.meta.url));
    expect(medirAcessibilidadeCss([readFileSync(theme, 'utf8')])).toEqual({
      focoVisivel: true,
      movimentoReduzido: true,
    });
  });

  it('o shell publica link de pulo sem estilo inline', () => {
    const shell = fileURLToPath(new URL('../layout/shell.css', import.meta.url));
    const css = readFileSync(shell, 'utf8');
    expect(visual.skipLink).toBe('cm-skip-link');
    expect(css).toContain('.cm-skip-link {');
    expect(css).toContain('.cm-skip-link:focus,');
    expect(css).toContain('var(--cm-surface)');
    expect(css).not.toContain('style=');
  });
});
