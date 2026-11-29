import { describe, expect, it } from 'vitest';
import {
  converterPlacaLegada, ehPlacaLegada, ehPlacaMercosul, formatarPlaca,
  formaDaPlaca, letraMercosul, normalizarPlaca, origemVisivelPlaca,
} from '../../src/ui/placas.js';

describe('placa canônica — função pura local', () => {
  it('normaliza sem inventar caracteres', () => {
    expect(normalizarPlaca(' abc-1c34 ')).toBe('ABC1C34');
    expect(normalizarPlaca('ábc1c34')).toBe('ABC1C34');
    expect(normalizarPlaca(null)).toBe('');
    expect(normalizarPlaca('ABC123456789')).toBe('ABC1234');
  });

  it('reconhece as duas formas oficiais', () => {
    expect(formaDaPlaca('ABC1234')).toBe('cinza');
    expect(formaDaPlaca('ABC1C34')).toBe('mercosul');
    expect(formaDaPlaca('ABC12C4')).toBe('invalida');
    expect(ehPlacaLegada('abc-1234')).toBe(true);
    expect(ehPlacaMercosul('abc1c34')).toBe(true);
    expect(ehPlacaMercosul('ABC1K34')).toBe(true);
  });

  it('aplica a tabela apenas ao segundo número', () => {
    expect(letraMercosul('0')).toBe('A');
    expect(letraMercosul('2')).toBe('C');
    expect(letraMercosul('9')).toBe('J');
    expect(letraMercosul(':')).toBeNull();
    expect(converterPlacaLegada('ABC1234')).toBe('ABC1C34');
    expect(converterPlacaLegada('abc-9090')).toBe('ABC9A90');
    expect(converterPlacaLegada('ABC1C34')).toBe('ABC1C34');
    // Valor fora dos formatos passa sem conversão; a normalização limita a 7 caracteres.
    expect(converterPlacaLegada('invalida')).toBe('INVALID');
  });

  it('não atribui origem a combinações nativas K–Z', () => {
    expect(origemVisivelPlaca('ABC1A34')).toBe('Derivada de placa cinza');
    expect(origemVisivelPlaca('ABC1J34')).toBe('Derivada de placa cinza');
    expect(origemVisivelPlaca('ABC1K34')).toBe('');
    expect(origemVisivelPlaca('ABC1Z34')).toBe('');
    expect(origemVisivelPlaca('ABC1234')).toBe('');
  });

  it('apresenta placa legível sem alterar o valor canônico', () => {
    expect(formatarPlaca('abc1c34')).toBe('ABC-1C34');
    expect(formatarPlaca('ABC1234')).toBe('ABC-1234');
    expect(formatarPlaca('')).toBe('');
  });
});
