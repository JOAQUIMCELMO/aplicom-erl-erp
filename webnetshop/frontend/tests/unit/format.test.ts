import { describe, expect, it } from 'vitest';
import {
  centavosDe, formatarData, formatarMoeda, mascaraCentavos, quantidadeDe,
  rotuloAgrupamento, rotuloStatusDevolucao, rotuloStatusPedido,
  rotuloStatusProduto, textoDe,
} from '../../src/ui/format.js';

describe('formatação de valores da WEBNETSHOP', () => {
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

  it('converte preços digitados sem aceitar número negativo ou inválido', () => {
    expect(centavosDe('10,00')).toBe(1000);
    expect(centavosDe('12.5')).toBe(1250);
    expect(centavosDe('0,50')).toBe(50);
    expect(Number.isNaN(centavosDe(''))).toBe(true);
    expect(Number.isNaN(centavosDe('-1'))).toBe(true);
    expect(Number.isNaN(centavosDe('1.234,56'))).toBe(true);
  });

  it('aceita apenas quantidades inteiras positivas', () => {
    expect(quantidadeDe('3')).toBe(3);
    expect(quantidadeDe(' 2 ')).toBe(2);
    expect(Number.isNaN(quantidadeDe('0'))).toBe(true);
    expect(Number.isNaN(quantidadeDe('-2'))).toBe(true);
    expect(Number.isNaN(quantidadeDe('1,5'))).toBe(true);
    expect(textoDe('  nome  ')).toBe('nome');
  });

  it('aplica máscara apenas para apresentação', () => {
    expect(mascaraCentavos('1234,5')).toBe('R$ 1.234,50');
    expect(mascaraCentavos('0,50')).toBe('R$ 0,50');
    expect(mascaraCentavos('abc')).toBe('');
  });

  it('traduz somente estados e agrupamentos conhecidos', () => {
    expect(rotuloStatusProduto('draft')).toBe('Rascunho');
    expect(rotuloStatusProduto('published')).toBe('Publicado');
    expect(rotuloStatusProduto('outro')).toBe('outro');
    expect(rotuloStatusPedido('pending_payment')).toBe('Aguardando pagamento');
    expect(rotuloStatusPedido('cancelled')).toBe('Cancelado');
    expect(rotuloStatusDevolucao('requested')).toBe('Solicitada');
    expect(rotuloStatusDevolucao('approved')).toBe('Aprovada');
    expect(rotuloAgrupamento('day')).toBe('Dia');
    expect(rotuloAgrupamento('channel')).toBe('Canal');
    expect(rotuloAgrupamento('product')).toBe('Produto');
  });
});
