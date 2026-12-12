import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AMBIENTES, colors, contraste, cssAmbientes, cssPaletaPersonalizada,
  cssTokensRaiz, tokensAmbiente,
} from '../src/index.js';

function ler(caminho: string): string {
  return readFileSync(fileURLToPath(new URL(`../${caminho}`, import.meta.url)), 'utf8');
}

const theme = ler('design/theme.css');
const studio = ler('design/color-studio.css');
const shell = ler('layout/shell.css');

describe('autovalidação do pacote publicado', () => {
  it('publica o bloco :root gerado a partir de designTokens', () => {
    expect(theme).toContain(cssTokensRaiz());
  });

  it('mantém design/color-studio.css sincronizado com o catálogo', () => {
    expect(studio).toBe(cssAmbientes());
  });

  it('usa no :root apenas cores declaradas na paleta', () => {
    const inicio = theme.indexOf(':root');
    const bloco = theme.slice(inicio, theme.indexOf('}', inicio));
    const encontradas = [...bloco.matchAll(/#[0-9a-f]{6}\b/gi)].map(
      (achado) => achado[0].toLowerCase(),
    );
    const permitidas = new Set<string>(Object.values(colors));
    expect(encontradas.length).toBeGreaterThan(0);
    for (const cor of encontradas) expect(permitidas).toContain(cor);
  });

  it('garante foco e texto da faixa profunda acima do mínimo', () => {
    expect(contraste(colors.focus, colors.surface)).toBeGreaterThanOrEqual(3);
    expect(contraste(colors.focus, colors.surfaceMuted)).toBeGreaterThanOrEqual(3);
    expect(contraste(colors.focusOnDeep, colors.deep)).toBeGreaterThanOrEqual(3);
    expect(contraste(colors.deepText, colors.deep)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(colors.mutedOnDeep, colors.deep)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(colors.onPrimary, colors.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('mede a composição real do shell nos 102 blocos de ambiente', () => {
    for (const ambiente of AMBIENTES) {
      for (const modo of ambiente.modos) {
        const tokens = tokensAmbiente(ambiente.id, modo)!;
        const pares: readonly (readonly [string, string, string, number])[] = [
          ['texto no main', tokens.textoEmSecundaria, tokens.secundaria, 4.5],
          ['muted no main', tokens.textoMutedEmSecundaria, tokens.secundaria, 4.5],
          ['muted no card', tokens.textoMuted, tokens.principal, 4.5],
          ['texto na principal', tokens.texto, tokens.principal, 4.5],
          ['texto na ação', tokens.textoEmImpacto, tokens.impacto, 4.5],
          ['texto no hover da ação', tokens.textoEmImpacto, tokens.impactoForte, 4.5],
        ];
        for (const [nome, frente, fundo, minimo] of pares) {
          expect(
            contraste(frente, fundo),
            `${ambiente.id}/${modo} ${nome}`,
          ).toBeGreaterThanOrEqual(minimo);
        }
      }
    }
  });

  it('liga a faixa profunda ao texto e ao foco corretos no shell', () => {
    expect(shell).toContain('background: var(--cm-deep)');
    expect(shell).toContain('color: var(--cm-deep-text)');
    expect(shell).toContain('outline-color: var(--cm-focus-on-deep)');
    expect(shell).toContain('color: var(--cm-muted-on-deep)');
    expect(shell).toContain('color: var(--cm-on-primary)');
  });

  it('publica hover distinto também em paleta personalizada', () => {
    const bloco = cssPaletaPersonalizada('APC-CUSTOM-TESTE', {
      principal: '#14243A',
      secundaria: '#E9E0CC',
      impacto: '#C69A35',
    });
    const forte = /--cm-primary-strong: #([0-9A-F]{6});/.exec(bloco)?.[1];
    expect(forte).toBeDefined();
    expect(forte).not.toBe('C69A35');
  });
});
