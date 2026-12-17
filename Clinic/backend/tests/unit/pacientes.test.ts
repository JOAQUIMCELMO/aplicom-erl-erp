import { describe, expect, it } from 'vitest';
import { normalizarCodigo, normalizarNome, validarContato, validarDataNascimento } from '../../src/domain/pacientes.js';
import { AppError } from '../../src/errors.js';

describe('domínio pacientes', () => {
  it('normaliza código e nome', () => {
    expect(normalizarCodigo('  pac-01  ')).toBe('PAC-01');
    expect(normalizarNome('  Ana   Maria  ')).toBe('Ana Maria');
  });

  it('aceita data de nascimento ISO válida e rejeita inválida', () => {
    expect(validarDataNascimento('1990-05-10')).toBe('1990-05-10');
    expect(validarDataNascimento('  ')).toBeNull();
    expect(() => validarDataNascimento('10/05/1990')).toThrow(AppError);
    expect(() => validarDataNascimento('1990-02-30')).toThrow(AppError);
  });

  it('rejeita contato excessivo', () => {
    expect(validarContato(' (11) 99999-0000 ')).toBe('(11) 99999-0000');
    expect(() => validarContato('x'.repeat(161))).toThrow(AppError);
  });
});
