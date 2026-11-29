import { and, eq, gte, lt, ne } from 'drizzle-orm';
import type { TenantDb } from '../db/client.js';
import { orderItems, orders } from '../db/schema.js';

export type Agrupamento = 'product' | 'channel' | 'day';

export async function relatorioVendas(
  tx: TenantDb,
  tenantId: string,
  from: Date,
  to: Date,
  groupBy: Agrupamento,
) {
  const pedidos = await tx.select({
    id: orders.id, channel: orders.channel, totalCents: orders.totalCents,
    createdAt: orders.createdAt,
  }).from(orders).where(and(
    eq(orders.tenantId, tenantId),
    gte(orders.createdAt, from),
    lt(orders.createdAt, to),
    ne(orders.status, 'cancelled'),
  ));

  const itens = await tx.select({
    orderId: orderItems.orderId, sku: orderItems.sku,
    quantity: orderItems.quantity, unitPriceCents: orderItems.unitPriceCents,
  }).from(orderItems).where(eq(orderItems.tenantId, tenantId));

  const pedidosPorId = new Map(pedidos.map((pedido) => [pedido.id, pedido]));
  const grupos = new Map<string, { revenueCents: number; orderCount: number }>();
  let totalCents = 0;

  for (const pedido of pedidos) {
    totalCents += pedido.totalCents;
    const chave = groupBy === 'channel'
      ? pedido.channel
      : groupBy === 'day'
        ? pedido.createdAt.toISOString().slice(0, 10)
        : null;
    if (chave) {
      const atual = grupos.get(chave) ?? { revenueCents: 0, orderCount: 0 };
      atual.revenueCents += pedido.totalCents;
      atual.orderCount += 1;
      grupos.set(chave, atual);
    }
  }

  if (groupBy === 'product') {
    for (const item of itens) {
      if (!pedidosPorId.has(item.orderId)) continue;
      const atual = grupos.get(item.sku) ?? { revenueCents: 0, orderCount: 0 };
      atual.revenueCents += item.quantity * item.unitPriceCents;
      atual.orderCount += 1;
      grupos.set(item.sku, atual);
    }
  }

  return {
    from, to, groupBy, totalCents, orderCount: pedidos.length,
    groups: Array.from(grupos.entries())
      .map(([key, valor]) => ({ key, ...valor }))
      .sort((a, b) => a.key.localeCompare(b.key)),
    generatedAt: new Date(),
  };
}
