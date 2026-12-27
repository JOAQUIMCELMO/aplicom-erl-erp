import { describe, expect, it } from 'vitest';
import {
  centavosDe, eventosDaAssinatura, formatarData, formatarMoeda,
  rotuloCiclo, rotuloEvento, rotuloStatusAssinatura, rotuloStatusCobranca,
  rotuloStatusReembolso, valorReembolsoValido,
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

  it('interpreta somente centavos inteiros não negativos', () => {
    expect(centavosDe('1200')).toBe(1200);
    expect(centavosDe(990)).toBe(990);
    expect(Number.isNaN(centavosDe('12,00'))).toBe(true);
    expect(Number.isNaN(centavosDe('-1'))).toBe(true);
  });

  it('impede reembolso acima do valor da cobrança antes de chamar a API', () => {
    expect(valorReembolsoValido(500, 1000)).toBe(true);
    expect(valorReembolsoValido(1000, 1000)).toBe(true);
    expect(valorReembolsoValido(1001, 1000)).toBe(false);
    expect(valorReembolsoValido(0, 1000)).toBe(false);
  });

  it('traduz rótulos sem sugerir pagamento confirmado', () => {
    expect(rotuloStatusCobranca('pending_homologacao')).toContain('Aguardando homologação');
    expect(rotuloStatusCobranca('pending_homologacao')).toContain('sem confirmação');
    expect(rotuloStatusReembolso('pending_homologacao')).toContain('nenhum estorno executado');
    expect(rotuloStatusAssinatura('paused')).toBe('Pausada');
    expect(rotuloCiclo('yearly')).toBe('Anual');
  });

  it('apresenta eventos devolvidos pelo backend', () => {
    const assinatura = {
      id: 'a', name: 'n', amountCents: 100, currency: 'BRL', cycle: 'monthly',
      events: [{ type: 'pause', actor: 'gestor', at: '2026-01-01T00:00:00.000Z' }],
    };
    expect(eventosDaAssinatura(assinatura)).toHaveLength(1);
    expect(rotuloEvento(assinatura.events[0])).toContain('pause');
    expect(rotuloEvento(assinatura.events[0])).toContain('gestor');
    expect(eventosDaAssinatura({ ...assinatura, events: undefined })).toEqual([]);
  });
});
