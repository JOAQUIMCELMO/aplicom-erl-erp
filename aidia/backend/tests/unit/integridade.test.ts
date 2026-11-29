import { describe, expect, it } from 'vitest';
import { numeroDeCore } from '../../src/domain/consumo.js';

describe('AIDIA — A6 integridade financeira e qualidade informada', () => {
  it('ausência permanece null, nunca zero ou estimativa local', () => {
    for (const valor of [undefined, null, '10', -1, Number.NaN, Infinity]) {
      expect(numeroDeCore(valor, 0, 100)).toBeNull();
    }
  });

  it('aceita somente números válidos informados pelo Core', () => {
    expect(numeroDeCore(0, 0, 100)).toBe(0);
    expect(numeroDeCore(87.5, 0, 100)).toBe(87.5);
    expect(numeroDeCore(100, 0, 100)).toBe(100);
    expect(numeroDeCore(101, 0, 100)).toBeNull();
  });
});
