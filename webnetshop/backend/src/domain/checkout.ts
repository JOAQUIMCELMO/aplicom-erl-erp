import { and, asc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { enviarEmail } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import {
  carts, notifications, orderItems, orders, products, shippingOptions,
  stockMovements, variants, webnetshopEvents,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { itensDoCarrinho } from './carts.js';
import { precoVigente } from './catalog.js';
import { conflitoDeCodigo } from './hierarchy.js';

export interface PedidoResposta {
  id: string;
  orderNumber: string;
  idempotencyKey: string;
  customerSessionId: string;
  status: string;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  channel: string;
  createdAt: Date;
  items: Array<{
    id: string; variantId: string; sku: string; description: string | null;
    quantity: number; unitPriceCents: number;
  }>;
  notifications: Array<{
    executionId: string; traceId: string; connectorVersion: string | null;
    idempotencyKey: string;
  }>;
}

async function pedidoNoBanco(tx: TenantDb, tenantId: string, pedidoId: string) {
  const [pedido] = await tx.select().from(orders).where(and(
    eq(orders.tenantId, tenantId), eq(orders.id, pedidoId),
  )).limit(1);
  if (!pedido) throw new AppError('NOT_FOUND', 'Pedido não encontrado nesta empresa.');

  const itens = await tx.select({
    id: orderItems.id, variantId: orderItems.variantId, sku: orderItems.sku,
    description: orderItems.description, quantity: orderItems.quantity,
    unitPriceCents: orderItems.unitPriceCents,
  }).from(orderItems).where(and(
    eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, pedidoId),
  )).orderBy(asc(orderItems.createdAt));

  const avisos = await tx.select().from(notifications).where(and(
    eq(notifications.tenantId, tenantId), eq(notifications.orderId, pedidoId),
  )).orderBy(asc(notifications.createdAt));

  return {
    id: pedido.id,
    orderNumber: pedido.orderNumber,
    idempotencyKey: pedido.idempotencyKey,
    customerSessionId: pedido.customerSessionId,
    status: pedido.status,
    subtotalCents: pedido.subtotalCents,
    shippingCents: pedido.shippingCents,
    totalCents: pedido.totalCents,
    channel: pedido.channel,
    createdAt: pedido.createdAt,
    items: itens,
    notifications: avisos.map((aviso) => ({
      executionId: aviso.executionId, traceId: aviso.traceId,
      connectorVersion: aviso.connectorVersion, idempotencyKey: aviso.idempotencyKey,
    })),
  } satisfies PedidoResposta;
}

export async function buscarPedido(tenantId: string, pedidoId: string) {
  return withTenant(tenantId, (tx) => pedidoNoBanco(tx, tenantId, pedidoId));
}

export async function listarPedidos(tenantId: string) {
  return withTenant(tenantId, async (tx) => {
    const linhas = await tx.select({ id: orders.id }).from(orders)
      .where(eq(orders.tenantId, tenantId))
      .orderBy(asc(orders.createdAt));
    const pedidos: PedidoResposta[] = [];
    for (const linha of linhas) {
      pedidos.push(await pedidoNoBanco(tx, tenantId, linha.id));
    }
    return pedidos;
  });
}

export interface CheckoutInput {
  cartId: string;
  idempotencyKey: string;
  shippingOptionId?: string;
  channel?: string;
}

interface Preparacao {
  sessionId: string;
  itens: Array<{
    variantId: string; sku: string; description: string | null;
    quantity: number; unitPriceCents: number;
  }>;
  subtotalCents: number;
  shippingCents: number;
  shippingOptionId: string | null;
  channel: string;
}

export interface ResultadoCheckout {
  pedido: PedidoResposta;
  replay: boolean;
}

export async function finalizarCheckout(
  tenantId: string,
  input: CheckoutInput,
  traceId: string,
): Promise<ResultadoCheckout> {
  const chave = input.idempotencyKey;

  // Replay é short-circuit ANTES de qualquer e-mail, cobrança ou baixa.
  const anterior = await withTenant(tenantId, async (tx) => {
    const [linha] = await tx.select({ id: orders.id }).from(orders).where(and(
      eq(orders.tenantId, tenantId), eq(orders.idempotencyKey, chave),
    )).limit(1);
    return linha?.id ?? null;
  });
  if (anterior) {
    return { pedido: await buscarPedido(tenantId, anterior), replay: true };
  }

  const agora = new Date();
  const preparacao = await withTenant(tenantId, async (tx): Promise<Preparacao> => {
    const [carrinho] = await tx.select().from(carts).where(and(
      eq(carts.tenantId, tenantId), eq(carts.id, input.cartId),
    )).limit(1);
    if (!carrinho) throw new AppError('NOT_FOUND', 'Carrinho não encontrado nesta empresa.');

    const itensCarrinho = await itensDoCarrinho(tx, tenantId, input.cartId);
    if (itensCarrinho.length === 0) {
      throw new AppError('INVALID_REQUEST', 'O carrinho está vazio.');
    }

    const itens: Preparacao['itens'] = [];
    for (const item of itensCarrinho) {
      const [vinculo] = await tx.select({ status: products.status })
        .from(variants)
        .innerJoin(products, eq(variants.productId, products.id))
        .where(and(eq(variants.tenantId, tenantId), eq(variants.id, item.variantId)))
        .limit(1);
      if (vinculo?.status !== 'published') throw new AppError('PRODUCT_NOT_PUBLISHED');

      const preco = await precoVigente(tx, tenantId, item.variantId, agora);
      itens.push({
        variantId: item.variantId, sku: item.sku, description: item.description,
        quantity: item.quantity, unitPriceCents: preco.amountCents,
      });
    }

    let shippingCents = 0;
    let shippingOptionId: string | null = null;
    if (input.shippingOptionId) {
      const [opcao] = await tx.select().from(shippingOptions).where(and(
        eq(shippingOptions.tenantId, tenantId),
        eq(shippingOptions.id, input.shippingOptionId),
        eq(shippingOptions.active, true),
      )).limit(1);
      if (!opcao) throw new AppError('NOT_FOUND', 'Opção de entrega não encontrada ou inativa.');
      shippingCents = opcao.amountCents;
      shippingOptionId = opcao.id;
    }

    return {
      sessionId: carrinho.sessionId, itens,
      subtotalCents: itens.reduce(
        (total, item) => total + item.quantity * item.unitPriceCents, 0,
      ),
      shippingCents, shippingOptionId, channel: input.channel ?? 'loja',
    };
  });

  // Verificação antecipada evita e-mail sem estoque; a transação final torna a
  // conferência atômica novamente antes de baixar o saldo.
  await withTenant(tenantId, async (tx) => {
    for (const item of preparacao.itens) {
      const [variante] = await tx.select({ stockOnHand: variants.stockOnHand })
        .from(variants).where(and(
          eq(variants.tenantId, tenantId), eq(variants.id, item.variantId),
        )).for('update').limit(1);
      if (!variante || variante.stockOnHand < item.quantity) throw new AppError('OUT_OF_STOCK');
    }
  });

  const pedidoId = uuidv7();
  const chaveEmail = `webnetshop-pedido-${pedidoId}-confirm`;

  try {
    await withTenant(tenantId, async (tx) => {
      const saldos = new Map<string, number>();
      for (const item of preparacao.itens) {
        const [variante] = await tx.select().from(variants).where(and(
          eq(variants.tenantId, tenantId), eq(variants.id, item.variantId),
        )).for('update').limit(1);
        if (!variante) throw new AppError('NOT_FOUND', 'Variante não encontrada nesta empresa.');
        if (variante.stockOnHand < item.quantity) throw new AppError('OUT_OF_STOCK');
        saldos.set(item.variantId, variante.stockOnHand - item.quantity);
      }

      const orderNumber = `WEB-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${pedidoId.slice(-8).toUpperCase()}`;
      await tx.insert(orders).values({
        id: pedidoId, tenantId, orderNumber, idempotencyKey: chave,
        customerSessionId: preparacao.sessionId, status: 'pending_payment',
        subtotalCents: preparacao.subtotalCents, shippingCents: preparacao.shippingCents,
        totalCents: preparacao.subtotalCents + preparacao.shippingCents,
        channel: preparacao.channel, shippingOptionId: preparacao.shippingOptionId,
      });

      for (const item of preparacao.itens) {
        await tx.insert(orderItems).values({
          id: uuidv7(), tenantId, orderId: pedidoId, variantId: item.variantId,
          sku: item.sku, description: item.description,
          quantity: item.quantity, unitPriceCents: item.unitPriceCents,
        });
        const saldo = saldos.get(item.variantId)!;
        await tx.update(variants).set({ stockOnHand: saldo }).where(and(
          eq(variants.tenantId, tenantId), eq(variants.id, item.variantId),
        ));
        await tx.insert(stockMovements).values({
          id: uuidv7(), tenantId, variantId: item.variantId, kind: 'sale',
          quantity: item.quantity, balanceAfter: saldo, orderId: pedidoId,
          note: `Pedido ${orderNumber}`,
        });
      }

      await tx.insert(webnetshopEvents).values({
        id: uuidv7(), tenantId, entityType: 'order', entityId: pedidoId,
        type: 'created', metadata: { idempotencyKey: chave },
      });
    });
  } catch (erro) {
    if (conflitoDeCodigo(erro)) {
      const existente = await withTenant(tenantId, async (tx) => {
        const [linha] = await tx.select({ id: orders.id }).from(orders).where(and(
          eq(orders.tenantId, tenantId), eq(orders.idempotencyKey, chave),
        )).limit(1);
        return linha?.id ?? null;
      });
      if (existente) {
        return { pedido: await buscarPedido(tenantId, existente), replay: true };
      }
    }
    throw erro;
  }

  // O e-mail é o efeito externo: só acontece depois do commit do pedido. Assim
  // nenhuma confirmação é enviada para uma transação que não persistiu.
  const envio = await publicarEmailComOutbox({
    tenantId,
    aggregateType: 'orders',
    aggregateId: pedidoId,
    recipient: 'cliente@aplicom.local',
    subject: `Confirmação do pedido ${pedidoId.slice(0, 8)}`,
    message: 'Seu pedido foi registrado na WEBNETSHOP e aguarda pagamento. Nenhuma cobrança foi realizada.',
    idempotencyKey: chaveEmail,
    traceId,
  }, enviarEmail);
  await withTenant(tenantId, async (tx) => {
    await tx.insert(notifications).values({
      id: uuidv7(), tenantId, orderId: pedidoId,
      recipient: 'cliente@aplicom.local', executionId: envio.execution_id,
      traceId: envio.trace_id, connectorVersion: envio.connector_version,
      idempotencyKey: chaveEmail,
    });
  });

  return { pedido: await buscarPedido(tenantId, pedidoId), replay: false };
}

export async function cancelarPedido(tenantId: string, pedidoId: string, actor: string) {
  return withTenant(tenantId, async (tx) => {
    const [bloqueado] = await tx.select().from(orders).where(and(
      eq(orders.tenantId, tenantId), eq(orders.id, pedidoId),
    )).for('update').limit(1);
    if (!bloqueado) throw new AppError('NOT_FOUND', 'Pedido não encontrado nesta empresa.');

    if (bloqueado.status === 'cancelled') {
      return {
        id: bloqueado.id, status: 'cancelled', cancelledAt: bloqueado.cancelledAt,
        stockRestored: true,
      };
    }

    const canceladoEm = new Date();
    await tx.update(orders).set({ status: 'cancelled', cancelledAt: canceladoEm }).where(and(
      eq(orders.tenantId, tenantId), eq(orders.id, pedidoId),
    ));

    const itens = await tx.select({
      variantId: orderItems.variantId, quantity: orderItems.quantity,
    }).from(orderItems).where(and(
      eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, pedidoId),
    ));
    for (const item of itens) {
      const [variante] = await tx.select().from(variants).where(and(
        eq(variants.tenantId, tenantId), eq(variants.id, item.variantId),
      )).for('update').limit(1);
      if (!variante) throw new AppError('NOT_FOUND', 'Variante não encontrada nesta empresa.');
      const saldo = variante.stockOnHand + item.quantity;
      await tx.update(variants).set({ stockOnHand: saldo }).where(and(
        eq(variants.tenantId, tenantId), eq(variants.id, item.variantId),
      ));
      await tx.insert(stockMovements).values({
        id: uuidv7(), tenantId, variantId: item.variantId, kind: 'restock',
        quantity: item.quantity, balanceAfter: saldo, orderId: pedidoId,
        note: 'Cancelamento de pedido',
      });
    }
    await tx.insert(webnetshopEvents).values({
      id: uuidv7(), tenantId, entityType: 'order', entityId: pedidoId,
      type: 'cancelled', actor, metadata: { itens: itens.length },
    });
    return {
      id: pedidoId, status: 'cancelled', cancelledAt: canceladoEm, stockRestored: true,
    };
  });
}
