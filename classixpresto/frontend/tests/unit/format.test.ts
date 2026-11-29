import { describe, expect, it } from 'vitest';
import {
  centavosDe, eventosDaDespesa, formatarData, formatarMoeda,
  linhasDoLote, rotuloEvento, rotuloStatusDespesa,
} from '../../src/ui/format.js';

describe('formatação de apresentação', () => {
  it('não inventa data para valor ausente ou inválido', () => {
    expect(formatarData(null)).toBe('—');
    expect(formatarData('não é data')).toBe('—');
    expect(formatarData('2026-01-01T00:00:00.000Z')).toMatch(/\d{2}\/\d{2}\/\d{4}/);
  });

  it('formata moeda em pt-BR a partir de centavos', () => {
    expect(formatarMoeda(123456)).toContain('1.234,56');
    expect(formatarMoeda(123456)).toContain('R$');
    expect(formatarMoeda(0)).toContain('0,00');
    expect(formatarMoeda(Number.NaN)).toBe('—');
    expect(formatarMoeda(undefined)).toBe('—');
  });

  it('interpreta o valor digitado em centavos sem inventar número', () => {
    expect(centavosDe('10,00')).toBe(1000);
    expect(centavosDe('12,50')).toBe(1250);
    expect(centavosDe('12.5')).toBe(1250);
    expect(centavosDe('0,50')).toBe(50);
    expect(Number.isNaN(centavosDe(''))).toBe(true);
    expect(Number.isNaN(centavosDe('-1'))).toBe(true);
    expect(Number.isNaN(centavosDe('abc'))).toBe(true);
  });

  it('traduz rótulos sem sugerir documento validado nem reembolso', () => {
    expect(rotuloStatusDespesa('draft')).toBe('Rascunho');
    expect(rotuloStatusDespesa('approved')).toContain('interno');
    expect(rotuloStatusDespesa('pending')).toBe('Aguardando aprovação');
  });

  it('apresenta eventos e linhas devolvidos pelo backend', () => {
    const eventos = [
      { type: 'approve', actor: 'gestor', createdAt: '2026-01-01T00:00:00.000Z' },
    ];
    expect(eventosDaDespesa(eventos)).toHaveLength(1);
    expect(rotuloEvento(eventos[0])).toContain('approve');
    expect(rotuloEvento(eventos[0])).toContain('gestor');
    expect(eventosDaDespesa(undefined)).toEqual([]);
    expect(linhasDoLote([{ a: 1 }])).toBe(1);
    expect(linhasDoLote(null)).toBe(0);
  });
});
