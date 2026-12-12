import { describe, expect, it } from 'vitest';
import {
  AMBIENTES, CATEGORIAS, COLOR_STUDIO_VERSION, CORES_COLOR_STUDIO,
  PADRAO_APLICOM_V1, ambientesPorCategoria, contraste,
  cssAmbientes, medirContrastesColorStudio, obterAmbiente, tokensAmbiente, validarUso,
} from '../src/index.js';

describe('COLOR STUDIO — catálogo homologado v1.1', () => {
  it('publica 51 ambientes em 8 categorias com ids sequenciais', () => {
    expect(COLOR_STUDIO_VERSION).toBe('1.1.0');
    expect(AMBIENTES).toHaveLength(51);
    expect(CATEGORIAS).toHaveLength(8);
    expect(AMBIENTES.map((ambiente) => ambiente.id)).toEqual(
      Array.from({ length: 51 }, (_, indice) => `APC-COLOR-${String(indice + 1).padStart(3, '0')}`),
    );
    expect(Object.fromEntries(CATEGORIAS.map(
      (categoria) => [categoria, ambientesPorCategoria(categoria).length],
    ))).toEqual({
      Clássico: 7,
      Moderno: 7,
      Futurista: 7,
      Tecnológico: 7,
      Minimalista: 6,
      Contemporâneo: 7,
      Realista: 5,
      Imperativo: 5,
    });
  });

  it('mantém a regra 60-30-10, HEX válido e os dois modos em todos os ambientes', () => {
    for (const ambiente of AMBIENTES) {
      expect(ambiente.ativo).toBe(true);
      expect(ambiente.versao).toBe(1);
      expect(ambiente.modos).toEqual(['claro', 'escuro']);
      expect(ambiente.regra.principal.proporcao).toBe(60);
      expect(ambiente.regra.secundaria.proporcao).toBe(30);
      expect(ambiente.regra.impacto.proporcao).toBe(10);
      for (const cor of [
        ambiente.regra.principal.hex,
        ambiente.regra.secundaria.hex,
        ambiente.regra.impacto.hex,
      ]) {
        expect(cor).toMatch(/^#[0-9A-F]{6}$/);
      }
    }
  });

  it('localiza ambientes por id e devolve undefined para id desconhecido', () => {
    expect(obterAmbiente('APC-COLOR-023')?.nome).toBe('Matrix');
    expect(obterAmbiente('APC-COLOR-050')?.nome).toBe('Success');
    expect(obterAmbiente('APC-COLOR-051')?.nome).toBe('Aplicom');
    expect(obterAmbiente('APC-COLOR-052')).toBeUndefined();
  });
});

describe('COLOR STUDIO — matemática e tokens', () => {
  it('calcula contraste WCAG de forma simétrica', () => {
    expect(contraste('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contraste('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
    expect(contraste('#14243A', '#14243A')).toBeCloseTo(1, 5);
  });

  it('gera tokens determinísticos e escolhe texto legível', () => {
    const claro = tokensAmbiente('APC-COLOR-001', 'claro');
    const escuro = tokensAmbiente('APC-COLOR-001', 'escuro');
    expect(claro).toEqual(tokensAmbiente('APC-COLOR-001', 'claro'));
    expect(claro?.impacto).toBe('#C69A35');
    expect(escuro?.impacto).toBe('#C69A35');
    expect(escuro?.principal).not.toBe(claro?.principal);
    expect(claro!.contrasteTexto).toBeGreaterThanOrEqual(4.5);
    expect(escuro!.contrasteTexto).toBeGreaterThanOrEqual(4.5);
    expect(contraste(claro!.principal, claro!.texto)).toBeCloseTo(claro!.contrasteTexto, 5);
  });

  it('rejeita ambiente desconhecido e modo inválido', () => {
    expect(tokensAmbiente('APC-COLOR-999')).toBeUndefined();
    expect(tokensAmbiente('APC-COLOR-001', 'meio' as 'claro')).toBeUndefined();
  });
});

describe('COLOR STUDIO — CSS publicado e fronteira do Vision', () => {
  const css = cssAmbientes();

  it('publica um bloco determinístico por ambiente e por modo', () => {
    expect(css).toBe(cssAmbientes());
    expect(css.match(/\[data-apc-ambiente=/g)).toHaveLength(102);
    for (const ambiente of AMBIENTES) {
      expect(css).toContain(`[data-apc-ambiente='${ambiente.id}'][data-apc-modo='claro']`);
      expect(css).toContain(`[data-apc-ambiente='${ambiente.id}'][data-apc-modo='escuro']`);
    }
  });

  it('não sobrescreve tokens semânticos nem introduz cor fora do conjunto publicado', () => {
    for (const variavel of ['--cm-success:', '--cm-warning:', '--cm-danger:', '--cm-info-soft:']) {
      expect(css).not.toContain(variavel);
    }
    const encontradas = [...css.matchAll(/#[0-9A-Fa-f]{6}\b/g)].map((achado) => achado[0].toUpperCase());
    expect(encontradas.length).toBeGreaterThan(0);
    for (const cor of encontradas) {
      expect(CORES_COLOR_STUDIO).toContain(cor);
    }
  });

  it('é aceito pelo validador do padrão APLICOM_V1', () => {
    const relatorio = validarUso({ cores: [...CORES_COLOR_STUDIO] }, PADRAO_APLICOM_V1);
    expect(relatorio.violacoes.filter((v) => v.regraId === 'CX-COR-001')).toHaveLength(0);
    expect(relatorio.conforme).toBe(true);
  });
});

describe('COLOR STUDIO — contraste dos pares renderizados', () => {
  it('mede os 11 pares de cada um dos 102 blocos e não admite violação', () => {
    const relatorio = medirContrastesColorStudio();
    expect(relatorio.pares).toHaveLength(1122);
    expect(relatorio.violacoes).toEqual([]);
    for (const par of relatorio.pares) {
      expect(par.razao).toBeGreaterThanOrEqual(par.minimo);
    }
  });

  it('publica um estado de hover distinto e legível em todos os blocos', () => {
    for (const ambiente of AMBIENTES) {
      for (const modo of ambiente.modos) {
        const tokens = tokensAmbiente(ambiente.id, modo)!;
        expect(tokens.impactoForte).not.toBe(tokens.impacto);
        expect(contraste(tokens.textoEmImpacto, tokens.impactoForte)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(cssAmbientes()).toContain('--cm-primary-strong: #');
  });

  it('liga os tokens publicados aos contextos de leitura do shell', () => {
    const css = cssAmbientes();
    expect(css.match(/\[data-apc-ambiente=/g)).toHaveLength(102);
    expect(css).toContain('--cm-focus: var(--apc-foco-secundaria);');
    expect(css).toContain('--cm-on-primary: var(--apc-texto-em-impacto);');
    expect(css).toContain('--cm-text-em-muted: var(--apc-texto-em-secundaria);');
    expect(css).toContain('[data-apc-ambiente].cm-shell');
    expect(css).toContain('[data-apc-ambiente] .cm-shell__main');
    expect(css).toContain('[data-apc-ambiente] .cm-alert.cm-alert--info');
  });
});
