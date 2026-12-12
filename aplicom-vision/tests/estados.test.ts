import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { colors, contraste, cssTokensRaiz, motion, zIndex } from '../src/index.js';

function ler(caminho: string): string {
  return readFileSync(fileURLToPath(new URL(`../${caminho}`, import.meta.url)), 'utf8');
}

const theme = ler('design/theme.css');
const shell = ler('layout/shell.css');

describe('estados e interação do CSS publicado', () => {
  it('publica tokens de movimento e camada no :root', () => {
    expect(cssTokensRaiz()).toContain(`--cm-motion-fast: ${motion.fast};`);
    expect(cssTokensRaiz()).toContain(`--cm-motion-ease: ${motion.ease};`);
    expect(cssTokensRaiz()).toContain(`--cm-z-sticky: ${zIndex.sticky};`);
    expect(cssTokensRaiz()).toContain(`--cm-z-menu: ${zIndex.menu};`);
    expect(theme).toContain(cssTokensRaiz());
  });

  it('cobre normal, hover, active, disabled e foco no botão', () => {
    expect(theme).toMatch(/^\.cm-button \{/m);
    expect(theme).toMatch(/^  \.cm-button:hover \{/m);
    expect(theme).toMatch(/^\.cm-button:active \{/m);
    expect(theme).toMatch(/^\.cm-button\[disabled\],/m);
    expect(theme).toContain('.cm-button[aria-disabled="true"]');
    expect(shell + theme).toMatch(/:focus-visible[^{}]*\{[^{}]*outline\s*:/);
  });

  it('só aplica hover em ponteiro fino com hover', () => {
    expect(theme).toMatch(/@media \(hover: hover\) and \(pointer: fine\)/);
    expect(theme).not.toMatch(/^\.cm-[^\n{]*:hover/m);
  });

  it('expõe estado de carregamento, vazio, erro e esqueleto', () => {
    for (const classe of [
      '.cm-empty', '.cm-loading', '.cm-spinner', '.cm-skeleton',
      '.cm-field__error', '.cm-alert--success', '.cm-alert--warning',
    ]) expect(theme).toContain(classe);
    expect(theme).toContain('.cm-input[aria-invalid="true"]');
  });

  it('tabela densa tem cabeçalho fixo, zebra e números tabulares', () => {
    expect(theme).toMatch(/\.cm-table--densa th \{[^}]*position: sticky;/s);
    expect(theme).toContain('.cm-table--densa tbody tr:nth-child(even)');
    expect(theme).toMatch(/\.cm-numero \{[^}]*font-variant-numeric: tabular-nums;/s);
    expect(theme).toContain('.cm-table tbody tr[aria-selected="true"]');
  });

  it('menu usa a camada certa e mantém alvo de 44 px', () => {
    expect(theme).toMatch(/\.cm-menu \{[^}]*z-index: var\(--cm-z-menu\);/s);
    expect(theme).toMatch(/\.cm-menu__item \{[^}]*min-height: 44px;/s);
    expect(theme).toMatch(/@media \(pointer: coarse\) \{[^@]*min-height: 44px;/s);
    expect(theme).toMatch(/  \.cm-menu__item:hover \{/);
  });

  it('rolagem suave é opt-in e respeita movimento reduzido', () => {
    expect(theme).toMatch(
      /@media \(prefers-reduced-motion: no-preference\) \{\s*\.cm-scroll-smooth \{\s*scroll-behavior: smooth;/,
    );
    expect(theme).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(theme).toContain('animation-duration: 0.01ms !important;');
    expect(theme).not.toMatch(/cursor:\s*url\(/);
  });

  it('mantém 4,5:1 nos textos dos novos estados', () => {
    const pares: Array<[string, string, string]> = [
      ['vazio/carregando', colors.textMuted, colors.surface],
      ['item de menu', colors.text, colors.surface],
      ['badge de sucesso', colors.success, colors.successSoft],
      ['badge de aviso', colors.warning, colors.warningSoft],
      ['badge de perigo', colors.danger, colors.dangerSoft],
      ['alertas de sucesso', colors.success, colors.successSoft],
      ['alertas de aviso', colors.warning, colors.warningSoft],
      ['alertas de perigo', colors.danger, colors.dangerSoft],
      ['seleção de linha', colors.infoText, colors.infoSoft],
    ];
    for (const [nome, frente, fundo] of pares) {
      expect(contraste(frente, fundo), nome).toBeGreaterThanOrEqual(4.5);
    }
  });
});
