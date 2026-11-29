import type { DadosCheckout, DadosDevolucao, DadosItem } from '../api/webnetshop.js';
import { quantidadeDe, textoDe } from './format.js';

export interface ResultadoValidacao<T> {
  ok: boolean;
  dados?: T;
  mensagem?: string;
}

/** Nenhum campo de pagamento externo é coletado, enviado ou armazenado aqui. */
export const CAMPOS_PROIBIDOS = [
  'cardNumber', 'cardToken', 'apiKey', 'clientSecret', 'providerUrl',
  'webhookUrl', 'bankToken',
] as const;

export function camposProibidos(
  dados: Record<string, string>,
): string[] {
  return CAMPOS_PROIBIDOS.filter((campo) => campo in dados);
}

/** O navegador só confere forma; preço, estoque e status são do backend. */
export function validarItem(
  dados: Record<string, string>,
): ResultadoValidacao<DadosItem> {
  const variantId = textoDe(dados.variantId);
  const quantity = quantidadeDe(dados.quantity);
  if (!variantId) {
    return { ok: false, mensagem: 'Selecione uma variante. Nada foi alterado.' };
  }
  if (Number.isNaN(quantity)) {
    return {
      ok: false,
      mensagem: 'Informe uma quantidade inteira positiva. Nada foi alterado.',
    };
  }
  return { ok: true, dados: { variantId, quantity } };
}

export function validarCheckout(
  dados: Record<string, string>,
): ResultadoValidacao<DadosCheckout> {
  const proibidos = camposProibidos(dados);
  if (proibidos.length > 0) {
    return {
      ok: false,
      mensagem: 'Dados de pagamento externo não são aceitos. Nada foi gravado.',
    };
  }
  const cartId = textoDe(dados.cartId);
  const idempotencyKey = textoDe(dados.idempotencyKey);
  if (!cartId) {
    return { ok: false, mensagem: 'Selecione um carrinho. Nada foi gravado.' };
  }
  if (idempotencyKey.length < 4 || idempotencyKey.length > 160) {
    return {
      ok: false,
      mensagem: 'Informe uma chave de idempotência entre 4 e 160 caracteres. Nada foi gravado.',
    };
  }
  const shippingOptionId = textoDe(dados.shippingOptionId);
  const channel = textoDe(dados.channel);
  return {
    ok: true,
    dados: {
      cartId,
      idempotencyKey,
      ...(shippingOptionId ? { shippingOptionId } : {}),
      ...(channel ? { channel } : {}),
    },
  };
}

export function validarDevolucao(
  dados: Record<string, string>,
): ResultadoValidacao<DadosDevolucao> {
  const orderId = textoDe(dados.orderId);
  const reason = textoDe(dados.reason);
  const variantId = textoDe(dados.variantId);
  const quantity = quantidadeDe(dados.quantity);
  if (!orderId || reason.length < 2) {
    return {
      ok: false,
      mensagem: 'Informe o pedido e o motivo da devolução. Nada foi gravado.',
    };
  }
  if (!variantId || Number.isNaN(quantity)) {
    return {
      ok: false,
      mensagem: 'Informe a variante e uma quantidade inteira positiva. Nada foi gravado.',
    };
  }
  return {
    ok: true,
    dados: {
      orderId, reason, items: [{ variantId, quantity }],
    },
  };
}

/** Chave local sugerida; o backend é quem garante o pedido único. */
export function chaveIdempotencia(): string {
  const parte = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : String(Date.now());
  return `webnetshop-${parte}`;
}
