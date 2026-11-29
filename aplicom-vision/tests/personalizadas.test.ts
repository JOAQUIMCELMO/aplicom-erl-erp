import { describe, expect, it } from 'vitest';
import {
  PADRAO_APLICOM_V1, cssPaletaPersonalizada, tokensPersonalizados,
  validarPaletaPersonalizada, validarUso,
} from '../src/index.js';

const PALETA = { principal: '#14243A', secundaria: '#E9E0CC', impacto: '#C69A35' };

describe('COLOR STUDIO — paletas personalizadas', () => {
  it('valida HEX e contraste da superfície do modo escolhido', () => {
    expect(validarPaletaPersonalizada(PALETA).valida).toBe(true);
    const semContraste = { ...PALETA, principal: '#777777' };
    expect(validarPaletaPersonalizada(semContraste).valida).toBe(false);
    expect(validarPaletaPersonalizada(semContraste, 'escuro').valida).toBe(true);
    expect(validarPaletaPersonalizada({ ...PALETA, impacto: 'verde' }).problemas.join(' '))
      .toContain('impacto deve ser HEX');
  });

  it('gera tokens determinísticos, com impacto intacto e contraste aceitável', () => {
    const claro = tokensPersonalizados(PALETA, 'claro');
    const escuro = tokensPersonalizados(PALETA, 'escuro');
    expect(claro).toEqual(tokensPersonalizados(PALETA, 'claro'));
    expect(claro.principal).toBe('#14243A');
    expect(claro.impacto).toBe('#C69A35');
    expect(escuro.impacto).toBe('#C69A35');
    expect(escuro.principal).not.toBe(claro.principal);
    expect(claro.contrasteTexto).toBeGreaterThanOrEqual(4.5);
    expect(escuro.contrasteTexto).toBeGreaterThanOrEqual(4.5);
  });

  it('recusa paleta inválida antes de gerar tokens', () => {
    expect(() => tokensPersonalizados({ ...PALETA, secundaria: 'xyz' })).toThrow(/inválida/);
  });

  it('publica CSS com id seguro e sem sobrescrever tokens semânticos', () => {
    const css = cssPaletaPersonalizada('APC-CUSTOM-EQUIPE', PALETA, 'escuro');
    expect(css).toContain("[data-apc-ambiente='APC-CUSTOM-EQUIPE'][data-apc-modo='escuro']");
    expect(css).toContain('--apc-impacto: #C69A35;');
    expect(css).toContain('--cm-surface: var(--apc-principal);');
    expect(css).not.toContain('--cm-success:');
    expect(css).not.toContain('--cm-danger:');
    expect(() => cssPaletaPersonalizada('APC-COLOR-001', PALETA)).toThrow(/Id inválido/);
  });

  it('só aceita cores personalizadas quando declaradas pelo consumidor', () => {
    const cor = '#123456';
    const semDeclaracao = validarUso({ cores: [cor] }, PADRAO_APLICOM_V1);
    const comDeclaracao = validarUso(
      { cores: [cor], coresPersonalizadas: [cor] },
      PADRAO_APLICOM_V1,
    );
    expect(semDeclaracao.violacoes.map((v) => v.regraId)).toContain('CX-COR-001');
    expect(comDeclaracao.violacoes.filter((v) => v.regraId === 'CX-COR-001')).toHaveLength(0);
    expect(comDeclaracao.conforme).toBe(true);
  });
});
