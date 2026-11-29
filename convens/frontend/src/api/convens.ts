import { requisitar, type FetchImpl } from './http.js';
import { BASE_API } from '../config.js';
import type {
  CanalConversa, Contato, Conversa, EventoConversa, ItemCatalogo, Mensagem,
  Pedido, PreferenciaVisual, ResultadoNotificacao, Saude, TagConversa,
  TipoContato,
} from '../types.js';

export interface ClienteConvens {
  saude(): Promise<Saude>;
  listarContatos(): Promise<Contato[]>;
  criarContato(dados: {
    name: string;
    email: string;
    phone: string;
    tipo: TipoContato;
    origem: string;
    consentimento: boolean;
  }): Promise<Contato>;
  buscarContato(id: string): Promise<Contato>;
  anonimizarContato(id: string, dados: { actor: string }): Promise<Contato>;
  vincularOportunidade(
    id: string, dados: { oportunidadeRef: string; actor: string },
  ): Promise<Contato>;
  listarConversas(): Promise<Conversa[]>;
  criarConversa(dados: {
    contactId: string;
    channel: CanalConversa;
    assunto: string;
  }): Promise<Conversa>;
  buscarConversa(id: string): Promise<Conversa>;
  atribuirConversa(
    id: string, dados: { operator: string; actor: string },
  ): Promise<Conversa>;
  encerrarConversa(id: string, dados: { actor: string }): Promise<Conversa>;
  listarEventosConversa(id: string): Promise<EventoConversa[]>;
  adicionarTag(
    id: string, dados: { tag: string; actor: string },
  ): Promise<TagConversa>;
  listarTags(id: string): Promise<TagConversa[]>;
  registrarMensagem(
    id: string, dados: { body: string; actor: string },
  ): Promise<Mensagem>;
  listarMensagens(id: string): Promise<Mensagem[]>;
  /** Capacidade a homologar: o backend bloqueia com CAPABILITY_NOT_PUBLISHED. */
  enviarWhatsapp(id: string, dados: { message: string }): Promise<unknown>;
  /** Única capacidade executada de verdade: demo determinística do Core. */
  notificarEmail(
    id: string, dados: { message?: string },
  ): Promise<ResultadoNotificacao>;
  listarItensCatalogo(): Promise<ItemCatalogo[]>;
  criarItemCatalogo(dados: {
    sku: string;
    name: string;
    amountCents: number;
    currency: string;
    available: boolean;
  }): Promise<ItemCatalogo>;
  alternarDisponibilidade(
    id: string, dados: { available: boolean; actor: string },
  ): Promise<ItemCatalogo>;
  listarPedidos(): Promise<Pedido[]>;
  criarPedido(dados: {
    conversationId: string;
    items: Array<{ sku: string; quantity: number }>;
    actor: string;
  }): Promise<Pedido>;
  buscarPedido(id: string): Promise<Pedido>;
  /** payment.charge está a homologar: bloqueio seguro esperado. */
  cobrarPedido(id: string): Promise<unknown>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
}

/** Todas as chamadas usam o token da pessoa; o tenant vem do token no Core. */
export function criarClienteConvens(
  baseUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteConvens {
  const chamar = <T>(
    path: string,
    body?: unknown,
    metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE',
  ): Promise<T> => requisitar<T>({
    baseUrl,
    path,
    method: metodo ?? (body === undefined ? 'GET' : 'POST'),
    body,
    token,
    fetchImpl,
  });

  const id = (valor: string): string => encodeURIComponent(valor);
  const base = BASE_API;

  return {
    saude: () => chamar('/health'),
    listarContatos: () => chamar(`${base}/contacts`),
    criarContato: (dados) => chamar(`${base}/contacts`, dados),
    buscarContato: (contatoId) => chamar(`${base}/contacts/${id(contatoId)}`),
    anonimizarContato: (contatoId, dados) =>
      chamar(`${base}/contacts/${id(contatoId)}/anonimizar`, dados),
    vincularOportunidade: (contatoId, dados) =>
      chamar(`${base}/contacts/${id(contatoId)}/vincular-oportunidade`, dados),
    listarConversas: () => chamar(`${base}/conversations`),
    criarConversa: (dados) => chamar(`${base}/conversations`, dados),
    buscarConversa: (conversaId) =>
      chamar(`${base}/conversations/${id(conversaId)}`),
    atribuirConversa: (conversaId, dados) =>
      chamar(`${base}/conversations/${id(conversaId)}/assign`, dados),
    encerrarConversa: (conversaId, dados) =>
      chamar(`${base}/conversations/${id(conversaId)}/close`, dados),
    listarEventosConversa: (conversaId) =>
      chamar(`${base}/conversations/${id(conversaId)}/events`),
    adicionarTag: (conversaId, dados) =>
      chamar(`${base}/conversations/${id(conversaId)}/tags`, dados),
    listarTags: (conversaId) =>
      chamar(`${base}/conversations/${id(conversaId)}/tags`),
    registrarMensagem: (conversaId, dados) =>
      chamar(`${base}/conversations/${id(conversaId)}/messages`, dados),
    listarMensagens: (conversaId) =>
      chamar(`${base}/conversations/${id(conversaId)}/messages`),
    enviarWhatsapp: (conversaId, dados) =>
      chamar(`${base}/conversations/${id(conversaId)}/enviar-whatsapp`, dados),
    notificarEmail: (conversaId, dados) =>
      chamar(`${base}/conversations/${id(conversaId)}/notificar-email`, dados),
    listarItensCatalogo: () => chamar(`${base}/catalog-items`),
    criarItemCatalogo: (dados) => chamar(`${base}/catalog-items`, dados),
    alternarDisponibilidade: (itemId, dados) =>
      chamar(`${base}/catalog-items/${id(itemId)}/disponibilidade`, dados),
    listarPedidos: () => chamar(`${base}/orders`),
    criarPedido: (dados) => chamar(`${base}/orders`, dados),
    buscarPedido: (pedidoId) => chamar(`${base}/orders/${id(pedidoId)}`),
    cobrarPedido: (pedidoId) =>
      chamar(`${base}/orders/${id(pedidoId)}/charge`, {}),
    visualPreferences: () => chamar(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) => chamar(
      `${base}/visual-preferences`, dados, 'PUT',
    ),
  };
}
