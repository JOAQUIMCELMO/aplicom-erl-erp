/**
 * Bloco `:root` do theme.css derivado de designTokens. Fonte única: qualquer
 * mudança de token muda o CSS publicado, e `tests/autovalidacao.test.ts` falha
 * se o arquivo commitado estiver desatualizado.
 */
import { colors, elevation, motion, radius, spacing, typography, zIndex } from './tokens.js';

function kebab(nome: string): string {
  return nome.replace(/[A-Z]/g, (letra) => `-${letra.toLowerCase()}`);
}

function variaveis(prefixo: string, tabela: Record<string, string>): string[] {
  return Object.entries(tabela).map(([nome, valor]) => `  --cm-${prefixo}${kebab(nome)}: ${valor};`);
}

/** Bloco `:root { ... }` completo, sem estado e sem dado de aplicativo. */
export function cssTokensRaiz(): string {
  return [
    ':root {',
    ...variaveis('', colors),
    '',
    ...variaveis('space-', spacing),
    '',
    ...variaveis('radius-', radius),
    '',
    `  --cm-font: ${typography.family};`,
    ...variaveis('size-', {
      sm: typography.sizeSm,
      md: typography.sizeMd,
      lg: typography.sizeLg,
      xl: typography.sizeXl,
    }),
    ...variaveis('shadow-', elevation),
    '',
    ...variaveis('motion-', motion),
    '',
    ...variaveis('z-', zIndex),
    '}',
  ].join('\n');
}
