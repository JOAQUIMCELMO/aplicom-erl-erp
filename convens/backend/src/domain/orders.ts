import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { catalogItems, orderItems, orders } from '../db/schema.js';
import { AppError } from '../errors.js';
import { buscarConversa } from './conversations.js';

export interface ItemPedido {
  sku: string;
  quantity: number;
}

export interface NovoPedido {
  conversationId: string;
  items: ItemPedido[];
  actor: string;
}

function chavePedido(conversationId: string): string {
  return `convens-${conversationId}-order`;
}

async function pedidoComItens(
  tx: TenantDb,
  tenantId: string,
  pedido: typeof orders.$inferSelect,
) {
  const itens = await tx
    .select()
    .from(orderItems)
    .where(and(
      eq(orderItems.tenantId, tenantId),
      eq(orderItems.orderId, pedido.id),
    ))
    .orderBy(asc(orderItems.createdAt), asc(orderItems.id));
  return {
    ...pedido,
    items: itens.map((item) => ({
      sku: item.sku,
      name: item.name,
      quantity: item.quantity,
      unitAmountCents: item.unitAmountCents,
    })),
  };
}

function buscarPedido(tx: TenantDb, tenantId: string, pedidoId: string) {
  return tx
    .select()
    .from(orders)
    .where(and(eq(orders.tenantId, tenantId), eq(orders.id, pedidoId)))
    .limit(1);
}

/**
 * Pedido originado da conversa. Nenhuma cobrança é executada: o status nasce
 * `pending_homologacao` e `/orders/:id/charge` sempre nega (D17).
 */
export async function criarPedido(
  tx: TenantDb,
  tenantId: string,
  input: NovoPedido,
) {
  await buscarConversa(tx, tenantId, input.conversationId);
  const idempotencyKey = chavePedido(input.conversationId);
  const condicao = and(
    eq(orders.tenantId, tenantId),
    eq(orders.idempotencyKey, idempotencyKey),
  );

  const [existente] = await tx.select().from(orders).where(condicao).limit(1);
  if (existente) return pedidoComItens(tx, tenantId, existente);

  const skus = [...new Set(input.items.map((item) => item.sku))];
  const disponiveis = await tx
    .select()
    .from(catalogItems)
    .where(and(
      eq(catalogItems.tenantId, tenantId),
      inArray(catalogItems.sku, skus),
    ));
  const porSku = new Map(disponiveis.map((item) => [item.sku, item]));

  let totalCents = 0;
  let currency: string | null = null;
  const itens: Array<{
    sku: string;
    name: string;
    quantity: number;
    unitAmountCents: number;
  }> = [];

  for (const item of input.items) {
    const catalogado = porSku.get(item.sku);
    if (!catalogado) {
      throw new AppError('INVALID_REQUEST', 'SKU não encontrado no catálogo.', {
        sku: item.sku,
      });
    }
    if (!catalogado.available) {
      throw new AppError('INVALID_REQUEST', 'SKU indisponível no catálogo.', {
        sku: item.sku,
      });
    }
    if (currency !== null && currency !== catalogado.currency) {
      throw new AppError('INVALID_REQUEST', 'Os itens do pedido têm moedas divergentes.', {
        sku: item.sku,
      });
    }
    currency = catalogado.currency;
    totalCents += catalogado.amountCents * item.quantity;
    itens.push({
      sku: item.sku,
      name: catalogado.name,
      quantity: item.quantity,
      unitAmountCents: catalogado.amountCents,
    });
  }

  if (currency === null) {
    throw new AppError('INVALID_REQUEST', 'O pedido deve conter ao menos um item.');
  }

  const [criado] = await tx.insert(orders).values({
    id: uuidv7(),
    tenantId,
    conversationId: input.conversationId,
    idempotencyKey,
    totalCents,
    currency,
    status: 'pending_homologacao',
    actor: input.actor,
  }).onConflictDoNothing().returning();

  let pedido = criado;
  if (!pedido) {
    const [concorrente] = await tx.select().from(orders).where(condicao).limit(1);
    pedido = concorrente;
  }
  if (!pedido) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar o pedido.');
  }

  if (criado) {
    await tx.insert(orderItems).values(itens.map((item) => ({
      id: uuidv7(),
      tenantId,
      orderId: pedido.id,
      sku: item.sku,
      name: item.name,
      quantity: item.quantity,
      unitAmountCents: item.unitAmountCents,
    })));
  }

  return pedidoComItens(tx, tenantId, pedido);
}

export async function listarPedidos(tx: TenantDb, tenantId: string) {
  const pedidos = await tx
    .select()
    .from(orders)
    .where(eq(orders.tenantId, tenantId))
    .orderBy(desc(orders.createdAt));
  // Uma conexão de transação executa uma consulta por vez. Promise.all aqui
  // intercalaria as buscas de itens na mesma sessão; a leitura é sequencial.
  const resultado: Awaited<ReturnType<typeof pedidoComItens>>[] = [];
  for (const pedido of pedidos) {
    resultado.push(await pedidoComItens(tx, tenantId, pedido));
  }
  return resultado;
}

export async function buscarPedidoPorId(
  tx: TenantDb,
  tenantId: string,
  pedidoId: string,
) {
  const [pedido] = await buscarPedido(tx, tenantId, pedidoId);
  if (!pedido) throw new AppError('NOT_FOUND', 'Pedido não encontrado.');
  return pedidoComItens(tx, tenantId, pedido);
}
