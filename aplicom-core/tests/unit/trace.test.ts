import { describe, expect, it } from 'vitest';
import { validarTraceId } from '../../src/shared/trace.js';

describe('Validação do Trace-Id', () => {
  it('aceita UUIDv7 e identificadores simples', () => {
    expect(validarTraceId('018f3d10-9a21-7c88-bb4e-1b2c3d4e5f60'))
      .toBe('018f3d10-9a21-7c88-bb4e-1b2c3d4e5f60');
    expect(validarTraceId('trace-divergencia_1.2')).toBe('trace-divergencia_1.2');
  });

  it('aceita ausência para geração pelo Core', () => {
    expect(validarTraceId(undefined)).toBeNull();
    expect(validarTraceId('')).toBeNull();
  });

  it('rejeita tamanho, espaços, controles e caracteres especiais', () => {
    for (const invalido of [
      'a'.repeat(129),
      'trace com espaço',
      'trace\nquebra',
      '-comeca-com-hifen',
      'trace/barra',
      'ação',
    ]) {
      expect(() => validarTraceId(invalido)).toThrow(/Trace-Id inválido/);
    }
  });
});
