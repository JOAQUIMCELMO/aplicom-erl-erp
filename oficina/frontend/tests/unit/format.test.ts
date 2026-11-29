import { describe, expect, it } from 'vitest';
import {
  centavosDe, eventosDaOrdem, formatarData, formatarMoeda, ordemEstaAberta,
  quantidadeDe, referenciaFoto, rotuloEvento, rotuloStatusOrdem, textoDe,
} from '../../src/ui/format.js';

describe('formatação e campos de formulário', () => {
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
  });

  it('converte valores digitados sem aceitar número negativo ou inválido', () => {
    expect(centavosDe('10,00')).toBe(1000);
    expect(centavosDe('12.5')).toBe(1250);
    expect(centavosDe('0,50')).toBe(50);
    expect(Number.isNaN(centavosDe(''))).toBe(true);
    expect(Number.isNaN(centavosDe('-1'))).toBe(true);
    expect(Number.isNaN(centavosDe('abc'))).toBe(true);
    expect(quantidadeDe('3')).toBe(3);
    expect(Number.isNaN(quantidadeDe('0'))).toBe(true);
    expect(Number.isNaN(quantidadeDe('-2'))).toBe(true);
    expect(textoDe('  nome  ')).toBe('nome');
  });

  it('traduz apenas os estados reais do backend', () => {
    expect(rotuloStatusOrdem('draft')).toBe('Rascunho — aguardando itens e orçamento');
    expect(rotuloStatusOrdem('in_progress')).toBe('Em execução');
    expect(rotuloStatusOrdem('ready')).toContain('retirada');
    expect(rotuloStatusOrdem('closed')).toBe('Fechada');
    expect(ordemEstaAberta('ready')).toBe(true);
    expect(ordemEstaAberta('closed')).toBe(false);
  });

  it('mostra eventos devolvidos pela API e referência de foto como texto', () => {
    const eventos = [{
      type: 'completed', actor: 'oficial', createdAt: '2026-01-01T00:00:00.000Z',
    }];
    expect(eventosDaOrdem(eventos)).toHaveLength(1);
    expect(eventosDaOrdem(undefined)).toEqual([]);
    expect(rotuloEvento(eventos[0])).toContain('completed');
    expect(rotuloEvento(eventos[0])).toContain('oficial');
    expect(referenciaFoto('foto/externa/1')).toBe('foto/externa/1');
    expect(referenciaFoto(null)).toBe('');
  });
});
