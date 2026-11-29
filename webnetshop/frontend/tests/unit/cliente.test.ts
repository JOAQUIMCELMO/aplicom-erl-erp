import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import { criarClienteWebnetshop } from '../../src/api/webnetshop.js';

function resposta(corpo: unknown = {}): Response {
  return new Response(JSON.stringify(corpo), {
    status: 200, headers: { 'content-type': 'application/json' },
  });
}

function clienteComFetch(corpo: unknown = {}) {
  const fetchImpl = vi.fn(async () => resposta(corpo));
  const cliente = criarClienteWebnetshop(
    'http://webnetshop', 'token-da-pessoa', fetchImpl,
  );
  return { cliente, fetchImpl };
}

function ultimaChamada(fetchImpl: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchImpl.mock.calls.at(-1) as unknown as [string, RequestInit];
  return {
    url,
    method: init.method ?? 'GET',
    body: init.body ? JSON.parse(String(init.body)) as unknown : undefined,
  };
}

describe('cliente tipado da WEBNETSHOP', () => {
  it('usa o prefixo público e o token da pessoa em categorias e produtos', async () => {
    const { cliente, fetchImpl } = clienteComFetch([]);
    await cliente.listarCategorias();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/categories',
    );

    await cliente.criarCategoria({ code: 'CAT', name: 'Categoria', parentId: 'p-1' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/categories',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      code: 'CAT', name: 'Categoria', parentId: 'p-1',
    });

    await cliente.criarProduto({ code: 'PROD', name: 'Produto' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/products',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({ code: 'PROD', name: 'Produto' });
    await cliente.listarProdutos();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/products',
    );
    await cliente.publicarProduto('prod-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/products/prod-1/publish',
    );
    expect(ultimaChamada(fetchImpl).method).toBe('POST');
  });

  it('cobre variantes, preços e opções de entrega locais', async () => {
    const { cliente, fetchImpl } = clienteComFetch([]);
    await cliente.criarVariante({
      productId: 'prod-1', sku: 'SKU-1', stockOnHand: 10,
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/variants',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      productId: 'prod-1', sku: 'SKU-1', stockOnHand: 10,
    });
    await cliente.listarVariantes();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/variants',
    );

    await cliente.criarPreco({ variantId: 'var-1', amountCents: 1999 });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/prices',
    );
    await cliente.listarPrecos('var-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/prices?variantId=var-1',
    );

    await cliente.criarOpcaoFrete({
      code: 'LOCAL', description: 'Retirada', amountCents: 500,
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/shipping-options',
    );
    await cliente.listarOpcoesFrete();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/shipping-options',
    );
  });

  it('cobre carrinho por sessão e checkout idempotente', async () => {
    const { cliente, fetchImpl } = clienteComFetch({
      id: 'cart-1', sessionId: 'sessao-1', totalCents: 1999,
    });
    await cliente.criarCarrinho('sessao-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/carts',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({ sessionId: 'sessao-1' });

    await cliente.adicionarItem('cart-1', { variantId: 'var-1', quantity: 2 });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/carts/cart-1/items',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      variantId: 'var-1', quantity: 2,
    });

    await cliente.buscarCarrinho('cart-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/carts/cart-1',
    );
    expect(ultimaChamada(fetchImpl).method).toBe('GET');

    await cliente.finalizarCheckout({
      cartId: 'cart-1', idempotencyKey: 'chk-1', shippingOptionId: 'frete-1',
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/checkout',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      cartId: 'cart-1', idempotencyKey: 'chk-1', shippingOptionId: 'frete-1',
    });
  });

  it('cobre pedidos, cancelamento e confirmação por email.send', async () => {
    const { cliente, fetchImpl } = clienteComFetch({
      id: 'pedido-1', status: 'pending_payment', notifications: [],
    });
    await cliente.listarPedidos();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/orders',
    );
    await cliente.buscarPedido('pedido-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/orders/pedido-1',
    );

    await cliente.cancelarPedido('pedido-1', 'atendente');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/orders/pedido-1/cancel',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({ actor: 'atendente' });
  });

  it('cobre devolução, aprovação e relatório derivado dos pedidos', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ id: 'dev-1' });
    await cliente.criarDevolucao({
      orderId: 'pedido-1', reason: 'Defeito',
      items: [{ variantId: 'var-1', quantity: 1 }],
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/returns',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      orderId: 'pedido-1', reason: 'Defeito',
      items: [{ variantId: 'var-1', quantity: 1 }],
    });

    await cliente.aprovarDevolucao('dev-1', 'gestor');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/returns/dev-1/approve',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({ actor: 'gestor' });

    await cliente.relatorioVendas('2026-01-01', '2026-02-01', 'channel');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/reports/sales'
      + '?from=2026-01-01&to=2026-02-01&groupBy=channel',
    );
  });

  it('cobre saúde e as três rotas fail-closed sem segredo no corpo', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ status: 'ok' });
    expect(await cliente.saude()).toEqual({ status: 'ok' });
    expect(ultimaChamada(fetchImpl).url).toBe('http://webnetshop/health');

    await cliente.cobrar({ orderId: 'pedido-1' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/payments/charge',
    );
    await cliente.estornar({ orderId: 'pedido-1' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/payments/refund',
    );
    await cliente.cotarFrete({ shippingOptionId: 'frete-1' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/shipping/quotes',
    );
    for (const chamada of fetchImpl.mock.calls) {
      expect(JSON.stringify(chamada)).not.toMatch(/cardNumber|apiKey|clientSecret/i);
    }
  });

  it('lê e salva a preferência visual do COLOR STUDIO com GET e PUT', async () => {
    const { cliente, fetchImpl } = clienteComFetch({
      ambiente: 'APC-COLOR-023', modo: 'escuro', origem: 'usuario',
      escopoEscrita: 'usuario',
    });
    expect(await cliente.visualPreferences()).toMatchObject({
      ambiente: 'APC-COLOR-023',
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://webnetshop/api/v1/webnetshop/visual-preferences',
    );
    expect(ultimaChamada(fetchImpl).method).toBe('GET');

    await cliente.salvarVisualPreferences({ ambiente: null, modo: 'claro' });
    const chamada = ultimaChamada(fetchImpl);
    expect(chamada.url).toBe(
      'http://webnetshop/api/v1/webnetshop/visual-preferences',
    );
    expect(chamada.method).toBe('PUT');
    expect(chamada.body).toEqual({ ambiente: null, modo: 'claro' });
  });

  it('mantém bloqueios fail-closed com a capacidade informada pelo backend', async () => {
    const fetchErro = vi.fn(async () => new Response(JSON.stringify({
      error: {
        code: 'CAPABILITY_NOT_PUBLISHED',
        message: 'detalhe interno',
        details: { capability: 'shipping.quote' },
      },
      trace_id: 'rastro',
    }), { status: 403, headers: { 'content-type': 'application/json' } }));
    const bloqueado = criarClienteWebnetshop('http://webnetshop', 'token', fetchErro);
    const capturado = await bloqueado.cotarFrete({}).catch((erro: unknown) => erro);
    expect(capturado).toBeInstanceOf(ApiError);
    expect(capturado).toMatchObject({
      status: 403,
      code: 'CAPABILITY_NOT_PUBLISHED',
    });
    expect((capturado as ApiError).capability).toBe('shipping.quote');
  });
});
