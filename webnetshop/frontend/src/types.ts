/** Tipos públicos devolvidos pela API da WEBNETSHOP. Nenhum segredo aqui. */

export interface Saude {
  status: string;
  app: string;
}

export interface Categoria {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  tenantId: string;
  createdAt: string;
}

export interface Produto {
  id: string;
  code: string;
  name: string;
  categoryId: string | null;
  status: 'draft' | 'published';
  tenantId: string;
  createdAt: string;
}

export interface Variante {
  id: string;
  productId: string;
  sku: string;
  description: string | null;
  stockOnHand: number;
  createdAt: string;
}

export interface Preco {
  id: string;
  variantId: string;
  amountCents: number;
  validFrom: string;
  validTo: string | null;
  createdAt: string;
}

export interface OpcaoFrete {
  id: string;
  code: string;
  description: string;
  amountCents: number;
  active: boolean;
  tenantId: string;
  createdAt: string;
}

export interface ItemCarrinho {
  id: string;
  variantId: string;
  quantity: number;
  unitPriceCents: number;
}

export interface Carrinho {
  id: string;
  sessionId: string;
  items: ItemCarrinho[];
  totalCents: number;
  createdAt: string;
}

export interface ItemPedido {
  id: string;
  variantId: string;
  sku: string;
  description: string | null;
  quantity: number;
  unitPriceCents: number;
}

export interface NotificacaoPedido {
  executionId: string;
  traceId: string;
  connectorVersion: string | null;
  idempotencyKey: string;
}

export interface Pedido {
  id: string;
  orderNumber: string;
  idempotencyKey: string;
  customerSessionId: string;
  status: string;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  channel: string;
  createdAt: string;
  items: ItemPedido[];
  notifications: NotificacaoPedido[];
}

export interface Devolucao {
  id: string;
  orderId: string;
  reason: string;
  status: string;
  createdAt: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  stockRestored?: boolean;
}

export interface GrupoVendas {
  key: string;
  revenueCents: number;
  orderCount: number;
}

export type AgrupamentoVendas = 'product' | 'channel' | 'day';

export interface RelatorioVendas {
  from: string;
  to: string;
  groupBy: AgrupamentoVendas;
  totalCents: number;
  orderCount: number;
  groups: GrupoVendas[];
  generatedAt: string;
}

export interface Contadores {
  categorias: number;
  produtos: number;
  variantes: number;
  pedidos: number;
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
