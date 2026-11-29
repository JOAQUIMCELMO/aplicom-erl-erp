import { describe, expect, it } from 'vitest';
import {
  camposProibidos, chaveIdempotencia, validarCheckout, validarDevolucao,
  validarItem,
} from '../../src/ui/checkout.js';

describe('validação local do checkout e da devolução', () => {
  it('aceita item com quantidade inteira positiva', () => {
    expect(validarItem({ variantId: 'var-1', quantity: '3' })).toEqual({
      ok: true, dados: { variantId: 'var-1', quantity: 3 },
    });
  });

  it('rejeita item sem variante ou com quantidade inválida', () => {
    expect(validarItem({ quantity: '3' }).mensagem).toContain('Selecione uma variante');
    expect(validarItem({ variantId: 'var-1', quantity: '0' }).mensagem)
      .toContain('quantidade inteira positiva');
    expect(validarItem({ variantId: 'var-1', quantity: '-1' }).ok).toBe(false);
  });

  it('aceita checkout com chave válida e opcionais', () => {
    const resultado = validarCheckout({
      cartId: 'cart-1', idempotencyKey: 'chk-1234',
      shippingOptionId: 'frete-1', channel: 'loja',
    });
    expect(resultado.ok).toBe(true);
    expect(resultado.dados).toEqual({
      cartId: 'cart-1', idempotencyKey: 'chk-1234',
      shippingOptionId: 'frete-1', channel: 'loja',
    });
  });

  it('exige carrinho e chave de idempotência entre 4 e 160 caracteres', () => {
    expect(validarCheckout({ idempotencyKey: 'chk-1' }).mensagem)
      .toContain('Selecione um carrinho');
    expect(validarCheckout({ cartId: 'cart-1', idempotencyKey: 'abc' }).mensagem)
      .toContain('4 e 160');
    expect(validarCheckout({ cartId: 'cart-1', idempotencyKey: 'x'.repeat(161) }).ok)
      .toBe(false);
  });

  it('recusa qualquer campo de pagamento externo antes de enviar', () => {
    expect(camposProibidos({ cardNumber: '4111', apiKey: 'x' })).toEqual([
      'cardNumber', 'apiKey',
    ]);
    const resultado = validarCheckout({
      cartId: 'cart-1', idempotencyKey: 'chk-1234', cardToken: 'tok-falso',
    });
    expect(resultado.ok).toBe(false);
    expect(resultado.dados).toBeUndefined();
    expect(resultado.mensagem).toContain('Dados de pagamento externo não são aceitos');
  });

  it('valida devolução e gera chave local sem segredo', () => {
    expect(validarDevolucao({
      orderId: 'pedido-1', reason: 'Defeito', variantId: 'var-1', quantity: '1',
    })).toEqual({
      ok: true,
      dados: {
        orderId: 'pedido-1', reason: 'Defeito',
        items: [{ variantId: 'var-1', quantity: 1 }],
      },
    });
    expect(validarDevolucao({
      orderId: 'pedido-1', reason: 'x', variantId: 'var-1', quantity: '1',
    }).ok).toBe(false);
    expect(validarDevolucao({
      orderId: 'pedido-1', reason: 'Defeito', variantId: '', quantity: '1',
    }).ok).toBe(false);
    expect(chaveIdempotencia()).toMatch(/^webnetshop-/);
  });
});
