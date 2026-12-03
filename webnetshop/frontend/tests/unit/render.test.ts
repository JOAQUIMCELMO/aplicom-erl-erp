import { describe, expect, it } from 'vitest';
import {
  AVISO_HOMOLOGACAO, AVISO_FINAL, blocoHomologacao, cartao, escapar,
  renderAviso, renderCarrinho, renderCatalogo, renderErro, renderHomologacao,
  renderLogin, renderMfa, renderPedidos, renderShell, renderVisaoGeral,
} from '../../src/ui/render.js';
import type { Pedido, Produto, RelatorioVendas, Variante } from '../../src/types.js';

const produto: Produto = {
  id: '11111111-1111-1111-1111-111111111111',
  code: 'PROD-1', name: 'Produto <script>', categoryId: null,
  status: 'draft', tenantId: 'tenant-1', createdAt: '2026-01-01T00:00:00.000Z',
};

const variante: Variante = {
  id: '22222222-2222-2222-2222-222222222222',
  productId: produto.id, sku: 'SKU-1', description: 'Vermelho',
  stockOnHand: 5, createdAt: '2026-01-01T00:00:00.000Z',
};

const pedido: Pedido = {
  id: '33333333-3333-3333-3333-333333333333',
  orderNumber: 'WN-1', idempotencyKey: 'chk-1234',
  customerSessionId: 'sessao-1', status: 'pending_payment',
  subtotalCents: 1999, shippingCents: 500, totalCents: 2499,
  channel: 'loja', createdAt: '2026-01-01T00:00:00.000Z',
  items: [{
    id: '44444444-4444-4444-4444-444444444444',
    variantId: variante.id, sku: variante.sku, description: variante.description,
    quantity: 1, unitPriceCents: 1999,
  }],
  notifications: [{
    executionId: 'exec-1', traceId: 'rastro-1',
    connectorVersion: '1.0.0', idempotencyKey: 'webnetshop-pedido-1-confirm',
  }],
};

const relatorio: RelatorioVendas = {
  from: '2026-01-01T00:00:00.000Z', to: '2026-02-01T00:00:00.000Z',
  groupBy: 'channel', totalCents: 2499, orderCount: 1,
  groups: [{ key: 'loja', revenueCents: 2499, orderCount: 1 }],
  generatedAt: '2026-02-01T00:00:00.000Z',
};

describe('renderização da WEBNETSHOP com APLICOM Vision', () => {
  it('escapa toda saída dinâmica', () => {
    expect(escapar('<script>alert(1)</script>'))
      .toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(escapar('&"\'')).toBe('&amp;&quot;&#39;');
    expect(escapar(null)).toBe('');
    expect(escapar(undefined)).toBe('');
    const tela = renderCatalogo({
      categorias: [], produtos: [produto], variantes: [], precos: [], fretes: [],
    });
    expect(tela).toContain('&lt;script&gt;');
    expect(tela).not.toContain('<script>');
  });

  it('mantém aviso permanente de homologação em todas as telas', () => {
    const telas = [
      renderLogin(),
      renderMfa(),
      renderShell('visao-geral', renderVisaoGeral({
        categorias: 0, produtos: 0, variantes: 0, pedidos: 0,
      })),
      renderShell('catalogo', renderCatalogo({
        categorias: [], produtos: [], variantes: [], precos: [], fretes: [],
      })),
      renderShell('carrinho-checkout', renderCarrinho({
        carrinhos: [], variantes: [], fretes: [],
      })),
      renderShell('pedidos-devolucoes', renderPedidos({
        pedidos: [], devolucoes: [],
      })),
      renderShell('homologacao', renderHomologacao()),
    ];
    for (const tela of telas) {
      expect(tela).toContain('A HOMOLOGAR');
      expect(tela).toContain('payment.charge');
      expect(tela).toContain('payment.refund');
      expect(tela).toContain('shipping.quote');
      expect(tela).toContain('Nenhuma cobrança');
    }
    expect(blocoHomologacao()).toContain(AVISO_HOMOLOGACAO.slice(0, 40));
    expect(AVISO_FINAL).toContain('Nenhuma cobrança foi realizada');
  });

  it('mostra as cinco seções e usa tokens do shell Vision', () => {
    const tela = renderShell('visao-geral', renderVisaoGeral({
      categorias: 2, produtos: 1, variantes: 3, pedidos: 4,
    }));
    for (const secao of [
      'visao-geral', 'catalogo', 'carrinho-checkout', 'pedidos-devolucoes',
      'homologacao',
    ]) {
      expect(tela).toContain(`data-secao="${secao}"`);
    }
    expect(tela).toContain('cm-shell__header');
    expect(tela).toContain('cm-shell__nav');
    expect(tela).toContain('cm-shell__main');
    expect(tela).toContain('cm-shell__footer');
    expect(tela).toContain('Indicadores da WEBNETSHOP');
    expect(tela).toContain('aria-current="page"');
  });

  it('mostra catálogo com publicação controlada e frete local', () => {
    const tela = renderCatalogo({
      categorias: [{
        id: 'cat-1', code: 'CAT-1', name: 'Categoria', parentId: null,
        tenantId: 'tenant-1', createdAt: '2026-01-01T00:00:00.000Z',
      }],
      produtos: [produto],
      variantes: [variante],
      precos: [{
        id: 'preco-1', variantId: variante.id, amountCents: 1999,
        validFrom: '2026-01-01T00:00:00.000Z', validTo: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      }],
      fretes: [{
        id: 'frete-1', code: 'LOCAL', description: 'Retirada',
        amountCents: 500, active: true, tenantId: 'tenant-1',
        createdAt: '2026-01-01T00:00:00.000Z',
      }],
    });
    expect(tela).toContain('Rascunho');
    expect(tela).toContain('data-action="publicar-produto"');
    expect(tela).toContain('data-id="11111111-1111-1111-1111-111111111111"');
    expect(tela).toContain('SKU-1');
    expect(tela).toContain('R$');
    expect(tela).toContain('Nenhuma transportadora externa é consultada');
    expect(tela).not.toMatch(/cardNumber|cardToken|clientSecret|apiKey/i);
  });

  it('oferece os bloqueios fail-closed no carrinho e nos pedidos', () => {
    const telaCarrinho = renderCarrinho({
      carrinhos: [{
        id: 'cart-1', sessionId: 'sessao-1', items: [], totalCents: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
      }],
      carrinho: {
        id: 'cart-1', sessionId: 'sessao-1', items: [], totalCents: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      variantes: [variante], fretes: [], chaveSugerida: 'chk-1234',
    });
    expect(telaCarrinho).toContain('data-action="finalizar-checkout"');
    expect(telaCarrinho).toContain('data-action="tentar-cobranca"');
    expect(telaCarrinho).toContain('data-action="tentar-cotacao"');
    expect(telaCarrinho).toContain('chk-1234');
    expect(telaCarrinho).toContain('aguardando pagamento');

    const telaPedidos = renderPedidos({
      pedidos: [pedido], pedido, devolucoes: [], relatorio,
    });
    expect(telaPedidos).toContain('data-action="tentar-estorno"');
    expect(telaPedidos).toContain('data-action="cancelar-pedido"');
    expect(telaPedidos).toContain('exec-1');
    expect(telaPedidos).toContain('rastro-1');
    expect(telaPedidos).toContain('webnetshop-pedido-1-confirm');
    expect(telaPedidos).toContain('email.send');
    expect(telaPedidos).toContain('Canal');
    expect(telaPedidos).not.toContain('Pago');
  });

  it('explica as capacidades executáveis e as bloqueadas', () => {
    const tela = renderHomologacao();
    expect(tela).toContain('Executável — demo determinística');
    expect(tela).toContain('CLASSIXPAY');
    expect(tela).toContain('APLICOM ENTREGAS');
    expect(tela).not.toContain('CLASSIXMAIL');
    expect(tela).toContain('CONVENS');
    expect(tela).toContain('Nenhum segredo de fornecedor');
    expect(renderErro('falha')).toContain('role="alert"');
    expect(renderAviso('concluído')).toContain('role="status"');
    expect(cartao('Título', '<p>Teste</p>')).toContain('<p>Teste</p>');
  });

  it('P2: mensagens de login e MFA são exibidas e anunciadas', () => {
    const mensagem = { tipo: 'erro' as const, texto: 'Falha de acesso.' };
    expect(renderLogin(mensagem)).toContain('role="alert"');
    expect(renderLogin(mensagem)).toContain('Falha de acesso.');
    expect(renderMfa(mensagem)).toContain('role="alert"');
    expect(renderMfa(mensagem)).toContain('Falha de acesso.');
  });

  it('P2: acessibilidade estrutural em cartões e tabelas', () => {
    const html = renderVisaoGeral({
        categorias: 0, produtos: 0, variantes: 0, pedidos: 0,
      });
    expect(html).toMatch(/<h2\b/);
    expect(html).toContain('<caption');
    expect(html).toContain('scope="col"');
  });

  it('P3: link de pulo e main identificados no shell', () => {
    const html = renderShell('visao-geral', '<p>conteúdo</p>');
    expect(html).toContain('class="cm-skip-link"');
    expect(html).toContain('href="#conteudo"');
    expect(html).toContain('Pular para o conteúdo');
    expect(html).toMatch(/<main[^>]*id="conteudo"/);
  });

  it('P3: autenticação declara autocomplete e MFA usa teclado numérico', () => {
    const login = renderLogin();
    expect(login).toContain('autocomplete="username"');
    expect(login).toContain('autocomplete="current-password"');
    expect(login).toContain('autocomplete="off"');
    const mfa = renderMfa();
    expect(mfa).toContain('autocomplete="one-time-code"');
    expect(mfa).toContain('inputmode="numeric"');
    expect(mfa).toContain('maxlength="6"');
  });
});
