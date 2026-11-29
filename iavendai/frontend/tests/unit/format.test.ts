import { describe, expect, it } from 'vitest';
import {
  centavosDe, formatarData, formatarMoeda, indentacaoCodigo, mascaraCentavos,
  quantidadeDe, rotuloConciliacao, rotuloLancamento, rotuloMovimento,
  rotuloStatusConciliacao, rotuloStatusLancamento, textoDe,
} from '../../src/ui/format.js';

describe('formatação e máscara de valores', () => {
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
    expect(Number.isNaN(centavosDe('1.234,56'))).toBe(true);
    expect(quantidadeDe('3')).toBe(3);
    expect(Number.isNaN(quantidadeDe('0'))).toBe(true);
    expect(Number.isNaN(quantidadeDe('-2'))).toBe(true);
    expect(textoDe('  nome  ')).toBe('nome');
  });

  it('aplica máscara apenas para apresentação', () => {
    expect(mascaraCentavos('1234,5')).toBe('1.234,50');
    expect(mascaraCentavos('0,50')).toBe('0,50');
    expect(mascaraCentavos('abc')).toBe('');
  });

  it('traduz somente estados conhecidos e apresenta hierarquia por código', () => {
    expect(rotuloStatusLancamento('draft')).toBe('Rascunho');
    expect(rotuloStatusLancamento('posted')).toBe('Lançado');
    expect(rotuloStatusLancamento('reversed')).toBe('Estornado');
    expect(rotuloStatusLancamento('outro')).toBe('outro');
    expect(rotuloStatusConciliacao('divergent')).toBe('Divergente');
    expect(rotuloStatusConciliacao('reviewed')).toBe('Revisado');
    expect(rotuloMovimento('entry')).toBe('Entrada');
    expect(rotuloMovimento('exit')).toBe('Saída');
    expect(rotuloMovimento('transfer')).toBe('Transferência');
    expect(indentacaoCodigo('1.1.01')).toBe('— — 1.1.01');
  });

  it('mostra o que o backend devolveu em lançamento e conciliação', () => {
    const lancamento = {
      id: 'l-1', entryDate: '2026-01-01T00:00:00.000Z', description: 'Aluguel',
      status: 'posted', periodId: null, totalDebitCents: 10000,
      totalCreditCents: 10000, createdAt: '2026-01-01T00:00:00.000Z',
    };
    expect(rotuloLancamento(lancamento)).toContain('Aluguel');
    expect(rotuloLancamento(lancamento)).toContain('R$');

    const conciliacao = {
      id: 'c-1', statementLineId: 'e-1', journalLineId: 'j-1', status: 'divergent',
      differenceCents: 500, reviewedBy: 'auditor', reviewedAt: '2026-01-02T00:00:00.000Z',
    };
    expect(rotuloConciliacao(conciliacao)).toContain('Divergente');
    expect(rotuloConciliacao(conciliacao)).toContain('auditor');
  });
});
