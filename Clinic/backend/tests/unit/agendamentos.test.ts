import { describe, expect, it } from 'vitest';
import { normalizarNotas, normalizarProfissional, validarJanela } from '../../src/domain/agendamentos.js';
import { AppError } from '../../src/errors.js';

describe('domínio agendamentos', () => {
  it('rejeita janela inválida', () => {
    const inicio = new Date('2026-12-20T10:00:00Z');
    expect(() => validarJanela(inicio, new Date('2026-12-20T09:59:59Z'))).toThrow(AppError);
    expect(() => validarJanela(inicio, inicio)).toThrow(AppError);
    expect(() => validarJanela(inicio, new Date('2026-12-20T10:30:00Z'))).not.toThrow();
  });

  it('normaliza profissional e notas', () => {
    expect(normalizarProfissional('  Dra.   Joana  ')).toBe('Dra. Joana');
    expect(normalizarNotas('  retorno  ')).toBe('retorno');
    expect(normalizarNotas('   ')).toBeNull();
    expect(() => normalizarProfissional('A')).toThrow(AppError);
  });
});
