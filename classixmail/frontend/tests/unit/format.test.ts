import { describe, expect, it } from 'vitest';
import {
  formatarData, formatarTamanho, rotuloTipoClassificacao,
} from '../../src/ui/format.js';

describe('formatação de apresentação', () => {
  it('não inventa data para valor ausente ou inválido', () => {
    expect(formatarData(null)).toBe('—');
    expect(formatarData(undefined)).toBe('—');
    expect(formatarData('não é data')).toBe('—');
  });

  it('formata data válida em pt-BR', () => {
    const texto = formatarData('2026-12-01T10:00:00.000Z');
    expect(texto).toMatch(/\d{2}\/\d{2}\/\d{4}/);
  });

  it('mostra tamanho de anexo sem inventar valor', () => {
    expect(formatarTamanho(-1)).toBe('—');
    expect(formatarTamanho(Number.NaN)).toBe('—');
    expect(formatarTamanho(512)).toBe('512 B');
    expect(formatarTamanho(2048)).toBe('2.0 KB');
    expect(formatarTamanho(2 * 1024 * 1024)).toBe('2.0 MB');
  });

  it('traduz os tipos de classificação', () => {
    expect(rotuloTipoClassificacao('fabrica')).toBe('Fábrica');
    expect(rotuloTipoClassificacao('pessoa')).toBe('Pessoa');
    expect(rotuloTipoClassificacao('diversos')).toBe('Diversos');
    expect(rotuloTipoClassificacao('outro')).toBe('outro');
  });
});
