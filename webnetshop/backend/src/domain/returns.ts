import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant } from '../db/client.js';
import {
  orderItems, orders, returnItems, returns, stockMovements, variants, webnetshopEvents,
} from '../db/schema.js';
import { AppError } from '../errors.js';

export interface DevolucaoInput {
  orderId: string;
  reason: string;
  items: Array<{ variantId: string; quantity: number }>;
}

export async function criarDevolucao(tenantId: string, input: DevolucaoInput) {
  return withTenant(tenantId, async (tx) => {
    const [pedido] = await tx.select({ id: orders.id }).from(orders).where(and(
      eq(orders.tenantId, tenantId), eq(orders.id, input.orderId),
    )).limit(1);
    if (!pedido) throw new AppError('NOT_FOUND', 'Pedido não encontrado nesta empresa.');
    if (input.items.length === 0) {
      throw new AppError('INVALID_REQUEST', 'Informe ao menos um item para devolução.');
    }

    const vendidos = await tx.select({
      variantId: orderItems.variantId, quantity: orderItems.quantity,
    }).from(orderItems).where(and(
      eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, input.orderId),
    ));
    const porVariante = new Map(vendidos.map((item) => [item.variantId, item.quantity]));
    for (const item of input.items) {
      const quantidade = porVariante.get(item.variantId);
      if (!quantidade || quantidade < item.quantity) {
        throw new AppError('INVALID_REQUEST', 'Item de devolução não corresponde ao pedido.');
      }
    }

    const [linha] = await tx.insert(returns).values({
      id: uuidv7(), tenantId, orderId: input.orderId, reason: input.reason,
    }).returning();
    for (const item of input.items) {
      await tx.insert(returnItems).values({
        id: uuidv7(), tenantId, returnId: linha!.id,
        variantId: item.variantId, quantity: item.quantity,
      });
    }
    await tx.insert(webnetshopEvents).values({
      id: uuidv7(), tenantId, entityType: 'return', entityId: linha!.id,
      type: 'requested', metadata: { orderId: input.orderId },
    });
    return {
      id: linha!.id, orderId: linha!.orderId, reason: linha!.reason,
      status: linha!.status, createdAt: linha!.createdAt,
    };
  });
}

export async function aprovarDevolucao(tenantId: string, id: string, actor: string) {
  return withTenant(tenantId, async (tx) => {
    const [linha] = await tx.select().from(returns).where(and(
      eq(returns.tenantId, tenantId), eq(returns.id, id),
    )).for('update').limit(1);
    if (!linha) throw new AppError('NOT_FOUND', 'Devolução não encontrada nesta empresa.');

    if (linha.status === 'approved') {
      return {
        id: linha.id, orderId: linha.orderId, reason: linha.reason,
        status: 'approved', approvedBy: linha.approvedBy, approvedAt: linha.approvedAt,
        stockRestored: true,
      };
    }

    const itens = await tx.select().from(returnItems).where(and(
      eq(returnItems.tenantId, tenantId), eq(returnItems.returnId, id),
    ));
    let stockRestored = false;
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
        id: uuidv7(), tenantId, variantId: item.variantId, kind: 'return',
        quantity: item.quantity, balanceAfter: saldo, returnId: id,
        note: `Devolução ${id}`,
      });
      stockRestored = true;
    }

    const aprovadoEm = new Date();
    await tx.update(returns).set({
      status: 'approved', approvedBy: actor, approvedAt: aprovadoEm,
    }).where(and(eq(returns.tenantId, tenantId), eq(returns.id, id)));
    await tx.insert(webnetshopEvents).values({
      id: uuidv7(), tenantId, entityType: 'return', entityId: id,
      type: 'approved', actor, metadata: { orderId: linha.orderId },
    });

    return {
      id: linha.id, orderId: linha.orderId, reason: linha.reason,
      status: 'approved', approvedBy: actor, approvedAt: aprovadoEm, stockRestored,
    };
  });
}
