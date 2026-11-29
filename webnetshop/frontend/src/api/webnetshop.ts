import { requisitar, type FetchImpl } from './http.js';
import { BASE_API } from '../config.js';
import type {
  AgrupamentoVendas, Categoria, Carrinho, Devolucao, OpcaoFrete, Pedido,
  Preco, PreferenciaVisual, Produto, RelatorioVendas, Saude, Variante,
} from '../types.js';

export interface DadosCategoria {
  code: string;
  name: string;
  parentId?: string;
}

export interface DadosProduto {
  code: string;
  name: string;
  categoryId?: string;
  description?: string;
  status?: 'draft' | 'published';
}

export interface DadosVariante {
  productId: string;
  sku: string;
  description?: string;
  stockOnHand: number;
}

export interface DadosPreco {
  variantId: string;
  amountCents: number;
  validFrom?: string;
}

export interface DadosFrete {
  code: string;
  description: string;
  amountCents: number;
  active?: boolean;
}

export interface DadosItem {
  variantId: string;
  quantity: number;
}

export interface DadosCheckout {
  cartId: string;
  idempotencyKey: string;
  shippingOptionId?: string;
  channel?: string;
}

export interface DadosDevolucao {
  orderId: string;
  reason: string;
  items: DadosItem[];
}

/** Todas as chamadas usam o token da pessoa; o tenant vem do token no Core. */
export interface ClienteWebnetshop {
  saude(): Promise<Saude>;
  listarCategorias(): Promise<Categoria[]>;
  criarCategoria(dados: DadosCategoria): Promise<Categoria>;
  listarProdutos(): Promise<Produto[]>;
  criarProduto(dados: DadosProduto): Promise<Produto>;
  publicarProduto(id: string): Promise<Produto>;
  listarVariantes(): Promise<Variante[]>;
  criarVariante(dados: DadosVariante): Promise<Variante>;
  listarPrecos(variantId: string): Promise<Preco[]>;
  criarPreco(dados: DadosPreco): Promise<Preco>;
  listarOpcoesFrete(): Promise<OpcaoFrete[]>;
  criarOpcaoFrete(dados: DadosFrete): Promise<OpcaoFrete>;
  criarCarrinho(sessionId?: string): Promise<Carrinho>;
  adicionarItem(cartId: string, dados: DadosItem): Promise<Carrinho['items'][number]>;
  buscarCarrinho(id: string): Promise<Carrinho>;
  finalizarCheckout(dados: DadosCheckout): Promise<Pedido>;
  listarPedidos(): Promise<Pedido[]>;
  buscarPedido(id: string): Promise<Pedido>;
  cancelarPedido(id: string, actor: string): Promise<Pedido | {
    id: string; status: string; cancelledAt: string | null; stockRestored: boolean;
  }>;
  criarDevolucao(dados: DadosDevolucao): Promise<Devolucao>;
  aprovarDevolucao(id: string, actor: string): Promise<Devolucao>;
  relatorioVendas(
    from: string,
    to: string,
    groupBy: AgrupamentoVendas,
  ): Promise<RelatorioVendas>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
  /** payment.charge está A HOMOLOGAR: o backend nega com 403. */
  cobrar(dados: { orderId?: string }): Promise<unknown>;
  /** payment.refund está A HOMOLOGAR: o backend nega com 403. */
  estornar(dados: { orderId?: string }): Promise<unknown>;
  /** shipping.quote está A HOMOLOGAR: o backend nega com 403. */
  cotarFrete(dados: { shippingOptionId?: string }): Promise<unknown>;
}

export function criarClienteWebnetshop(
  baseUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteWebnetshop {
  const obter = <T>(path: string): Promise<T> =>
    requisitar<T>({ baseUrl, path, token, fetchImpl });
  const enviar = <T>(path: string, body: unknown = {}): Promise<T> =>
    requisitar<T>({ baseUrl, path, method: 'POST', body, token, fetchImpl });

  const id = (valor: string): string => encodeURIComponent(valor);
  const base = BASE_API;
  const categorias = `${base}/categories`;
  const produtos = `${base}/products`;
  const variantes = `${base}/variants`;
  const precos = `${base}/prices`;
  const fretes = `${base}/shipping-options`;
  const carrinhos = `${base}/carts`;
  const pedidos = `${base}/orders`;
  const devolucoes = `${base}/returns`;

  return {
    saude: () => obter('/health'),
    listarCategorias: () => obter(categorias),
    criarCategoria: (dados) => enviar(categorias, dados),
    listarProdutos: () => obter(produtos),
    criarProduto: (dados) => enviar(produtos, dados),
    publicarProduto: (produtoId) =>
      enviar(`${produtos}/${id(produtoId)}/publish`),
    listarVariantes: () => obter(variantes),
    criarVariante: (dados) => enviar(variantes, dados),
    listarPrecos: (variantId) =>
      obter(`${precos}?variantId=${id(variantId)}`),
    criarPreco: (dados) => enviar(precos, dados),
    listarOpcoesFrete: () => obter(fretes),
    criarOpcaoFrete: (dados) => enviar(fretes, dados),
    criarCarrinho: (sessionId) =>
      enviar(carrinhos, sessionId ? { sessionId } : {}),
    adicionarItem: (cartId, dados) =>
      enviar(`${carrinhos}/${id(cartId)}/items`, dados),
    buscarCarrinho: (cartId) => obter(`${carrinhos}/${id(cartId)}`),
    finalizarCheckout: (dados) => enviar(`${base}/checkout`, dados),
    listarPedidos: () => obter(pedidos),
    buscarPedido: (pedidoId) => obter(`${pedidos}/${id(pedidoId)}`),
    cancelarPedido: (pedidoId, actor) =>
      enviar(`${pedidos}/${id(pedidoId)}/cancel`, { actor }),
    criarDevolucao: (dados) => enviar(devolucoes, dados),
    aprovarDevolucao: (devolucaoId, actor) =>
      enviar(`${devolucoes}/${id(devolucaoId)}/approve`, { actor }),
    relatorioVendas: (from, to, groupBy) => obter(
      `${base}/reports/sales?from=${encodeURIComponent(from)}`
      + `&to=${encodeURIComponent(to)}&groupBy=${id(groupBy)}`,
    ),
    visualPreferences: () => obter(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) => requisitar<PreferenciaVisual>({
      baseUrl,
      path: `${base}/visual-preferences`,
      method: 'PUT',
      body: dados,
      token,
      fetchImpl,
    }),
    cobrar: (dados) => enviar(`${base}/payments/charge`, dados),
    estornar: (dados) => enviar(`${base}/payments/refund`, dados),
    cotarFrete: (dados) => enviar(`${base}/shipping/quotes`, dados),
  };
}
