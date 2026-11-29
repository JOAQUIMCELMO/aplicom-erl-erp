import { describe, expect, it } from 'vitest';
import {
  centavosDe, formatarData, formatarMoeda, inteiroPositivo,
  rotuloAgrupamento, rotuloStatusEntrega, rotuloStatusRota, textoDe,
} from '../../src/ui/format.js';

describe('formatação de valores da APLICOM ENTREGAS', () => {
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
  });

  it('aceita apenas inteiros positivos para capacidade e posição', () => {
    expect(inteiroPositivo('3')).toBe(3);
    expect(inteiroPositivo(' 2 ')).toBe(2);
    expect(Number.isNaN(inteiroPositivo('0'))).toBe(true);
    expect(Number.isNaN(inteiroPositivo('-2'))).toBe(true);
    expect(Number.isNaN(inteiroPositivo('1,5'))).toBe(true);
    expect(textoDe('  nome  ')).toBe('nome');
  });

  it('traduz somente estados conhecidos de entregas e rotas', () => {
    expect(rotuloStatusEntrega('pending')).toBe('Aguardando atribuição');
    expect(rotuloStatusEntrega('in_transit')).toBe('Em transporte');
    expect(rotuloStatusEntrega('delivered')).toBe('Entregue');
    expect(rotuloStatusEntrega('outro')).toBe('outro');
    expect(rotuloStatusRota('planned')).toBe('Planejada');
    expect(rotuloStatusRota('in_progress')).toBe('Em andamento');
    expect(rotuloStatusRota('outro')).toBe('outro');
  });

  it('traduz agrupamentos conhecidos do relatório', () => {
    expect(rotuloAgrupamento('status')).toBe('Situação');
    expect(rotuloAgrupamento('zone')).toBe('Zona');
    expect(rotuloAgrupamento('day')).toBe('Dia');
  });
});
