// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import type { ClienteWebnetshop } from '../../src/api/webnetshop.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import { criarApp } from '../../src/ui/app.js';
import type { Carrinho, Pedido, PreferenciaVisual } from '../../src/types.js';

const carrinho: Carrinho = {
  id: 'cart-1', sessionId: 'sessao-1', totalCents: 1999,
  createdAt: '2026-01-01T00:00:00.000Z',
  items: [{
    id: 'item-1', variantId: 'var-1', quantity: 1, unitPriceCents: 1999,
  }],
};

const pedido: Pedido = {
  id: 'pedido-1', orderNumber: 'WN-1', idempotencyKey: 'chk-1234',
  customerSessionId: 'sessao-1', status: 'pending_payment',
  subtotalCents: 1999, shippingCents: 500, totalCents: 2499,
  channel: 'loja', createdAt: '2026-01-01T00:00:00.000Z',
  items: [{
    id: 'item-pedido-1', variantId: 'var-1', sku: 'SKU-1', description: 'Vermelho',
    quantity: 1, unitPriceCents: 1999,
  }],
  notifications: [{
    executionId: 'exec-1', traceId: 'rastro-1',
    connectorVersion: '1.0.0', idempotencyKey: 'webnetshop-pedido-pedido-1-confirm',
  }],
};

function clienteFalso() {
  return {
    saude: vi.fn(async () => ({ status: 'ok', app: 'WEBNETSHOP' })),
    listarCategorias: vi.fn(async () => []),
    criarCategoria: vi.fn(async () => ({})),
    listarProdutos: vi.fn(async () => []),
    criarProduto: vi.fn(async () => ({})),
    publicarProduto: vi.fn(async () => ({})),
    listarVariantes: vi.fn(async () => []),
    criarVariante: vi.fn(async () => ({})),
    listarPrecos: vi.fn(async () => []),
    criarPreco: vi.fn(async () => ({})),
    listarOpcoesFrete: vi.fn(async () => []),
    criarOpcaoFrete: vi.fn(async () => ({})),
    criarCarrinho: vi.fn(async () => carrinho),
    adicionarItem: vi.fn(async () => carrinho.items[0]),
    buscarCarrinho: vi.fn(async () => carrinho),
    finalizarCheckout: vi.fn(async () => pedido),
    listarPedidos: vi.fn(async () => [pedido]),
    buscarPedido: vi.fn(async () => pedido),
    cancelarPedido: vi.fn(async () => ({ ...pedido, status: 'cancelled' })),
    criarDevolucao: vi.fn(async () => ({})),
    aprovarDevolucao: vi.fn(async () => ({})),
    relatorioVendas: vi.fn(async () => ({
      from: '2026-01-01T00:00:00.000Z', to: '2026-02-01T00:00:00.000Z',
      groupBy: 'day' as const, totalCents: 0, orderCount: 0,
      groups: [], generatedAt: '2026-02-01T00:00:00.000Z',
    })),
    visualPreferences: vi.fn(async (): Promise<PreferenciaVisual> => ({
      ambiente: null, modo: 'claro', origem: 'padrao', escopoEscrita: 'usuario',
    })),
    salvarVisualPreferences: vi.fn(async (dados: {
      ambiente: string | null; modo: 'claro' | 'escuro';
    }) => ({
      ...dados, origem: 'usuario' as const, escopoEscrita: 'usuario' as const,
    })),
    cobrar: vi.fn(async () => ({})),
    estornar: vi.fn(async () => ({})),
    cotarFrete: vi.fn(async () => ({})),
  };
}

function authFalsa(mfa = false, sair = vi.fn(async () => undefined)): CoreAuth & {
  sair: ReturnType<typeof vi.fn>;
} {
  return {
    entrar: vi.fn(async () => ({
      token: mfa ? 'token-pendente' : 'token-cheio', mfaRequerido: mfa,
    })),
    verificarMfa: vi.fn(async () => 'token-cheio'),
    sair,
  } as unknown as CoreAuth & { sair: ReturnType<typeof vi.fn> };
}

async function entrar(
  root: HTMLElement,
  cliente: ReturnType<typeof clienteFalso>,
  auth: CoreAuth = authFalsa(),
  mfa = false,
): Promise<void> {
  criarApp(root, {
    coreAuth: auth,
    armazenamento: armazenamentoMemoria(),
    clienteFactory: () => cliente as unknown as ClienteWebnetshop,
    configuracao: { coreUrl: 'http://core', webnetshopUrl: 'http://webnetshop' },
  }).iniciar();

  const login = root.querySelector<HTMLFormElement>('form[data-action="login"]')!;
  for (const [nome, valor] of Object.entries({
    email: 'usuario@empresa-a.com', password: 'senha-teste', tenantId: 'tenant-1',
  })) {
    login.querySelector<HTMLInputElement>(`[name="${nome}"]`)!.value = valor;
  }
  login.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  if (mfa) {
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="mfa"]'),
    ).not.toBeNull());
    const formulario = root.querySelector<HTMLFormElement>('form[data-action="mfa"]')!;
    formulario.querySelector<HTMLInputElement>('[name="code"]')!.value = '123456';
    formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }
}

function navegar(root: HTMLElement, secao: string): void {
  const botao = [...root.querySelectorAll<HTMLElement>('[data-action="nav"]')]
    .find((elemento) => elemento.dataset.secao === secao);
  if (!botao) throw new Error(`Seção ${secao} não encontrada.`);
  botao.click();
}

function clicar(root: HTMLElement, acao: string, id?: string): void {
  const botao = [...root.querySelectorAll<HTMLElement>(`[data-action="${acao}"]`)]
    .find((elemento) => !id || elemento.dataset.id === id);
  if (!botao) throw new Error(`Ação ${acao} não encontrada.`);
  botao.click();
}

function enviarForm(
  root: HTMLElement,
  acao: string,
  valores: Record<string, string> = {},
): void {
  const formulario = root.querySelector<HTMLFormElement>(`form[data-action="${acao}"]`);
  if (!formulario) throw new Error(`Formulário ${acao} não encontrado.`);
  for (const [nome, valor] of Object.entries(valores)) {
    const campo = formulario.querySelector<HTMLInputElement | HTMLSelectElement>(
      `[name="${nome}"]`,
    );
    if (!campo) throw new Error(`Campo ${nome} não encontrado.`);
    campo.value = valor;
  }
  formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

function bloqueio(capacidade: string): ApiError {
  return new ApiError({
    code: 'CAPABILITY_NOT_PUBLISHED',
    message: `detalhe interno de ${capacidade}`,
    details: { capability: capacidade },
  }, 403);
}

describe('mensagens seguras e fronteira da WEBNETSHOP', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  it('entra, conclui MFA e mantém o aviso permanente', async () => {
    const root = document.getElementById('app')!;
    const auth = authFalsa(true);
    await entrar(root, clienteFalso(), auth, true);

    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da WEBNETSHOP'));
    expect(auth.verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('payment.charge');
    expect(root.textContent).toContain('email.send');
  });

  it('bloqueia payment.charge sem cobrar nem mudar status', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.cobrar.mockRejectedValueOnce(bloqueio('payment.charge'));
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da WEBNETSHOP'));

    navegar(root, 'carrinho-checkout');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="tentar-cobranca"]'),
    ).not.toBeNull());
    enviarForm(root, 'tentar-cobranca');

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade payment.charge ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('detalhe interno de payment.charge');
    expect(root.textContent).toContain('Nenhuma cobrança foi realizada');
    expect(cliente.finalizarCheckout).not.toHaveBeenCalled();
  });

  it('bloqueia payment.refund e shipping.quote sem efeito', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.estornar.mockRejectedValueOnce(bloqueio('payment.refund'));
    cliente.cotarFrete.mockRejectedValueOnce(bloqueio('shipping.quote'));
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da WEBNETSHOP'));

    navegar(root, 'pedidos-devolucoes');
    await vi.waitFor(() => expect(
      root.querySelector('[data-action="selecionar-pedido"]'),
    ).not.toBeNull());
    clicar(root, 'selecionar-pedido', pedido.id);
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="tentar-estorno"]'),
    ).not.toBeNull());
    enviarForm(root, 'tentar-estorno');
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade payment.refund ainda não está publicada',
    ));
    expect(root.textContent).toContain('Nenhum estorno foi emitido');
    expect(root.textContent).not.toContain('detalhe interno de payment.refund');

    navegar(root, 'carrinho-checkout');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="tentar-cotacao"]'),
    ).not.toBeNull());
    enviarForm(root, 'tentar-cotacao');
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade shipping.quote ainda não está publicada',
    ));
    expect(root.textContent).toContain('Nenhuma cotação externa foi consultada');
    expect(root.textContent).not.toContain('detalhe interno de shipping.quote');
  });

  it('recusa campo de pagamento externo antes de chamar o checkout', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da WEBNETSHOP'));
    navegar(root, 'carrinho-checkout');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="finalizar-checkout"]'),
    ).not.toBeNull());

    const formulario = root.querySelector<HTMLFormElement>(
      'form[data-action="finalizar-checkout"]',
    )!;
    const cartId = formulario.querySelector<HTMLSelectElement>('[name="cartId"]')!;
    const opcao = document.createElement('option');
    opcao.value = carrinho.id;
    opcao.textContent = carrinho.sessionId;
    cartId.append(opcao);
    cartId.value = carrinho.id;
    const chave = formulario.querySelector<HTMLInputElement>('[name="idempotencyKey"]')!;
    chave.value = 'chk-1234';
    const proibido = document.createElement('input');
    proibido.name = 'cardToken';
    proibido.value = 'tok-falso';
    formulario.append(proibido);
    formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Dados de pagamento externo não são aceitos',
    ));
    expect(cliente.finalizarCheckout).not.toHaveBeenCalled();
  });

  it('recebe confirmação de email.send com execução e rastro', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da WEBNETSHOP'));
    navegar(root, 'carrinho-checkout');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="criar-carrinho"]'),
    ).not.toBeNull());
    enviarForm(root, 'criar-carrinho');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="finalizar-checkout"] select[name="cartId"] option[value="cart-1"]'),
    ).not.toBeNull());
    enviarForm(root, 'finalizar-checkout', {
      cartId: carrinho.id, idempotencyKey: 'chk-1234',
    });

    await vi.waitFor(() => expect(root.textContent).toContain('Pedido WN-1 registrado'));
    await vi.waitFor(() => expect(root.textContent).toContain('execução exec-1'));
    expect(root.textContent).toContain('rastro rastro-1');
    expect(root.textContent).toContain('email.send');
    expect(root.textContent).toContain('aguardando pagamento');
    expect(root.textContent).not.toContain('cobrança realizada com sucesso');
  });

  it('nunca mostra credencial no DOM e revoga a sessão ao sair', async () => {
    const root = document.getElementById('app')!;
    const sair = vi.fn(async () => undefined);
    await entrar(root, clienteFalso(), authFalsa(false, sair));
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da WEBNETSHOP'));

    for (const secao of [
      'catalogo', 'carrinho-checkout', 'pedidos-devolucoes', 'homologacao',
    ]) {
      navegar(root, secao);
      await vi.waitFor(() => expect(root.textContent).toContain('A HOMOLOGAR'));
      expect(root.innerHTML).not.toMatch(
        /cardNumber|cardToken|clientSecret|apiKey|providerUrl|webhookUrl/i,
      );
      expect(root.querySelector('input[type="file"]')).toBeNull();
    }

    clicar(root, 'logout');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="login"]'),
    ).not.toBeNull());
    expect(sair).toHaveBeenCalledWith('token-cheio');
  });

  it('P2: recusa identificador pai inválido antes de chamar o backend', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da WEBNETSHOP'));
    navegar(root, 'catalogo');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="criar-categoria"]'),
    ).not.toBeNull());

    enviarForm(root, 'criar-categoria', {
      code: 'INV', name: 'Categoria inválida', parentId: 'nao-e-uuid',
    });

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Identificador informado é inválido. Informe um UUID existente ou deixe em branco. Nada foi gravado.',
    ));
    expect(cliente.criarCategoria).not.toHaveBeenCalled();
    expect(root.textContent).not.toContain('IDENTIFICADOR_INVALIDO');
  });
});
