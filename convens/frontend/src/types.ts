/** Formatos devolvidos pela API do CONVENS. Apresentação, sem regra de negócio. */

export type TipoContato = 'cliente' | 'empresa_compradora';
export type CanalConversa = 'whatsapp' | 'email';
export type StatusConversa = 'aberta' | 'encerrada' | string;
export type StatusPedido = 'pending_homologacao' | string;

export interface Contato {
  id: string;
  name: string;
  email: string;
  phone: string;
  tipo: TipoContato | string;
  origem: string;
  /** Metadado declarativo do RCAFácil. Nenhuma chamada ao outro aplicativo. */
  oportunidadeRef: string | null;
  consentimento: boolean;
  anonimizado: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Conversa {
  id: string;
  contactId: string;
  channel: CanalConversa | string;
  assunto: string;
  status: StatusConversa;
  operator: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface EventoConversa {
  type: string;
  actor: string;
  createdAt: string;
}

export interface TagConversa {
  tag: string;
  actor?: string;
  createdAt?: string;
  [chave: string]: unknown;
}

export interface Mensagem {
  id: string;
  conversationId: string;
  direction: string;
  body: string;
  status: string;
  createdAt?: string;
}

export interface ItemCatalogo {
  id?: string;
  sku: string;
  name: string;
  amountCents: number;
  currency: string;
  available: boolean;
}

export interface ItemPedido {
  sku: string;
  name?: string;
  quantity: number;
  unitAmountCents?: number;
}

export interface Pedido {
  id: string;
  conversationId: string;
  idempotencyKey: string;
  totalCents: number;
  currency: string;
  status: StatusPedido;
  actor: string;
  createdAt?: string;
  updatedAt?: string;
  items: ItemPedido[];
}

/** A execução só acontece pela capacidade email.send, demo determinística do Core. */
export interface ResultadoNotificacao {
  execution_id: string;
  trace_id: string;
  enviado: boolean;
}

export interface Saude {
  status: string;
  app: string;
}

export interface Contadores {
  contatos: number;
  conversasAbertas: number;
  pedidos: number;
  itensCatalogo: number;
}

export interface DetalheConversa {
  conversa?: Conversa;
  eventos: EventoConversa[];
  tags: TagConversa[];
  mensagens: Mensagem[];
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
