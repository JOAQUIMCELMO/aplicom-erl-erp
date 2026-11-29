import { describe, expect, it } from 'vitest';
import {
  centavosDe, eventosDaConversa, formatarData, formatarMoeda,
  itensPedidoValidos, quantidadeDe, rotuloCanal, rotuloEvento,
  rotuloStatusConversa, rotuloStatusPedido, rotuloTipoContato,
} from '../../src/ui/format.js';

describe('formatação de apresentação', () => {
  it('não inventa data para valor ausente ou inválido', () => {
    expect(formatarData(null)).toBe('—');
    expect(formatarData('não é data')).toBe('—');
  });

  it('formata centavos em moeda pt-BR sem perder precisão', () => {
    expect(formatarMoeda(12345)).toContain('123,45');
    expect(formatarMoeda(500, 'USD')).toContain('5,00');
    expect(formatarMoeda(null)).toBe('—');
  });

  it('interpreta somente centavos e quantidades inteiros não negativos', () => {
    expect(centavosDe('1200')).toBe(1200);
    expect(centavosDe(990)).toBe(990);
    expect(Number.isNaN(centavosDe('12,00'))).toBe(true);
    expect(Number.isNaN(centavosDe('-1'))).toBe(true);
    expect(quantidadeDe('3')).toBe(3);
    expect(Number.isNaN(quantidadeDe('zero'))).toBe(true);
    expect(Number.isNaN(quantidadeDe('-2'))).toBe(true);
  });

  it('valida itens do pedido antes de qualquer chamada à API', () => {
    expect(itensPedidoValidos([{ sku: 'SKU-1', quantity: 1 }])).toBe(true);
    expect(itensPedidoValidos([{ sku: 'SKU-1', quantity: 0 }])).toBe(false);
    expect(itensPedidoValidos([{ sku: '', quantity: 1 }])).toBe(false);
    expect(itensPedidoValidos([])).toBe(false);
    expect(itensPedidoValidos([{ sku: 'SKU-1', quantity: Number.NaN }])).toBe(false);
  });

  it('traduz rótulos sem sugerir entrega de mensagem ou pagamento confirmado', () => {
    expect(rotuloStatusPedido('pending_homologacao')).toContain('Aguardando homologação');
    expect(rotuloStatusPedido('pending_homologacao')).toContain('sem confirmação');
    expect(rotuloStatusConversa('aberta')).toBe('Aberta');
    expect(rotuloTipoContato('empresa_compradora')).toBe('Empresa compradora');
    expect(rotuloCanal('whatsapp')).toContain('registro local');
  });

  it('apresenta eventos devolvidos pelo backend', () => {
    const eventos = [
      { type: 'assign', actor: 'gestor', createdAt: '2026-01-01T00:00:00.000Z' },
    ];
    expect(eventosDaConversa(eventos)).toHaveLength(1);
    expect(rotuloEvento(eventos[0])).toContain('assign');
    expect(rotuloEvento(eventos[0])).toContain('gestor');
    expect(eventosDaConversa(undefined)).toEqual([]);
  });
});
