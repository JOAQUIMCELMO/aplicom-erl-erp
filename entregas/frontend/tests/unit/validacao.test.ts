import { describe, expect, it } from 'vitest';
import {
  camposProibidos, chaveIdempotencia, validarAtribuicao, validarConclusao,
  validarEntrega, validarEntregador, validarOpcao, validarRota,
  validarVeiculo, validarZona,
} from '../../src/ui/validacao.js';

const janela = {
  scheduledFrom: '2026-01-01T10:00:00.000Z',
  scheduledTo: '2026-01-01T12:00:00.000Z',
};

describe('validação local da APLICOM ENTREGAS', () => {
  it('aceita zona com prefixo de CEP e opção local com valor', () => {
    expect(validarZona({
      code: 'ZONA-1', name: 'Centro', cepPrefix: '013',
    })).toEqual({
      ok: true, dados: { code: 'ZONA-1', name: 'Centro', cepPrefix: '013' },
    });
    expect(validarOpcao({
      code: 'LOCAL', description: 'Entrega local', amountCents: '15,00',
    })).toEqual({
      ok: true,
      dados: { code: 'LOCAL', description: 'Entrega local', amountCents: 1500 },
    });
  });

  it('rejeita zona e opção incompletas ou inválidas', () => {
    expect(validarZona({ code: 'Z', name: 'A', cepPrefix: '013' }).ok).toBe(false);
    expect(validarZona({
      code: 'Z', name: 'Zona', cepPrefix: 'abc',
    }).mensagem).toContain('prefixo de CEP');
    expect(validarOpcao({
      code: 'LOCAL', description: 'Entrega', amountCents: '-1',
    }).ok).toBe(false);
  });

  it('valida veículo com placa legada ou Mercosul e entregador', () => {
    expect(validarVeiculo({
      code: 'VEI-1', plate: 'abc1234', capacityKg: '500', model: 'Van',
    })).toEqual({
      ok: true,
      dados: {
        code: 'VEI-1', plate: 'ABC1234', capacityKg: 500, model: 'Van',
      },
    });
    expect(validarVeiculo({
      code: 'VEI-2', plate: 'ABC1C34', capacityKg: '500',
    }).ok).toBe(true);
    expect(validarVeiculo({
      code: 'VEI-3', plate: 'INVALIDA', capacityKg: '500',
    }).ok).toBe(false);
    expect(validarEntregador({ code: 'ENT-1', name: 'Maria' })).toEqual({
      ok: true, dados: { code: 'ENT-1', name: 'Maria' },
    });
    expect(validarEntregador({ code: 'ENT-1', name: 'M' }).ok).toBe(false);
  });

  it('exige janela válida para a rota e posição inteira na atribuição', () => {
    const rota = validarRota({
      code: 'ROTA-1', vehicleId: 'veiculo-1', driverId: 'entregador-1',
      startsAt: '2026-01-01T10:00:00.000Z',
      endsAt: '2026-01-01T14:00:00.000Z',
    });
    expect(rota.ok).toBe(true);
    expect(rota.dados).toMatchObject({
      startsAt: '2026-01-01T10:00:00.000Z',
      endsAt: '2026-01-01T14:00:00.000Z',
    });
    expect(validarRota({
      code: 'ROTA-1', vehicleId: 'veiculo-1', driverId: 'entregador-1',
      startsAt: '2026-01-01T14:00:00.000Z',
      endsAt: '2026-01-01T10:00:00.000Z',
    }).ok).toBe(false);
    expect(validarAtribuicao({ routeId: 'rota-1', position: '2' })).toEqual({
      ok: true, dados: { routeId: 'rota-1', position: 2 },
    });
    expect(validarAtribuicao({ routeId: 'rota-1', position: '0' }).ok).toBe(false);
  });

  it('exige chave única, CEP e janela válidos na entrega', () => {
    const entrega = validarEntrega({
      idempotencyKey: 'ent-1234', zoneId: 'zona-1',
      deliveryOptionId: 'opcao-1', recipientName: 'Ana',
      address: 'Rua A, 1', cep: '01310100',
      reference: 'PEDIDO-999', ...janela,
    });
    expect(entrega.ok).toBe(true);
    expect(entrega.dados).toMatchObject({
      cep: '01310-100', reference: 'PEDIDO-999',
    });
    expect(validarEntrega({
      idempotencyKey: 'abc', zoneId: 'zona-1', deliveryOptionId: 'opcao-1',
      recipientName: 'Ana', address: 'Rua A, 1', cep: '01310100', ...janela,
    }).mensagem).toContain('4 e 160');
    expect(validarEntrega({
      idempotencyKey: 'ent-1234', zoneId: 'zona-1', deliveryOptionId: 'opcao-1',
      recipientName: 'Ana', address: 'Rua A, 1', cep: '013', ...janela,
    }).ok).toBe(false);
  });

  it('recusa credenciais de fornecedor e gera chave local sem segredo', () => {
    expect(camposProibidos({ apiKey: 'x', trackingToken: 'y' })).toEqual([
      'apiKey', 'trackingToken',
    ]);
    const conclusao = validarConclusao({
      recipientName: 'Ana', reference: 'REC-1', actor: 'entregador',
      note: 'Entregue',
      carrierToken: 'token-falso',
    });
    expect(conclusao.ok).toBe(false);
    expect(conclusao.dados).toBeUndefined();
    expect(conclusao.mensagem).toContain('Dados de fornecedor');
    expect(validarConclusao({
      recipientName: 'Ana', reference: 'REC-1', actor: 'entregador',
    })).toEqual({
      ok: true,
      dados: { recipientName: 'Ana', reference: 'REC-1', actor: 'entregador' },
    });
    expect(chaveIdempotencia()).toMatch(/^entregas-/);
  });
});
