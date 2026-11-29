import { and, asc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import { cartItems, carts, products, variants } from '../db/schema.js';
import { AppError } from '../errors.js';
import { precoVigente } from './catalog.js';
import { semConflitoDeCodigo } from './hierarchy.js';

function respostaItem(linha: typeof cartItems.$inferSelect) {
  return {
    id: linha.id, cartId: linha.cartId, variantId: linha.variantId,
    quantity: linha.quantity, unitPriceCents: linha.unitPriceCents,
    createdAt: linha.createdAt,
  };
}

export async function criarCarrinho(tenantId: string, sessionId?: string) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    const [linha] = await tx.insert(carts).values({
      id: uuidv7(), tenantId, sessionId: sessionId ?? `sessao-${uuidv7()}`,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar carrinho.');
    return {
      id: linha.id, sessionId: linha.sessionId,
      tenantId: linha.tenantId, createdAt: linha.createdAt,
    };
  }));
}

export async function adicionarItem(tenantId: string, input: {
  cartId: string; variantId: string; quantity: number;
}) {
  return withTenant(tenantId, async (tx) => {
    const [carrinho] = await tx.select({ id: carts.id }).from(carts).where(and(
      eq(carts.tenantId, tenantId), eq(carts.id, input.cartId),
    )).limit(1);
    if (!carrinho) throw new AppError('NOT_FOUND', 'Carrinho não encontrado nesta empresa.');

    const [variante] = await tx.select({
      id: variants.id, productId: variants.productId,
    }).from(variants).where(and(
      eq(variants.tenantId, tenantId), eq(variants.id, input.variantId),
    )).limit(1);
    if (!variante) throw new AppError('NOT_FOUND', 'Variante não encontrada nesta empresa.');

    const [produto] = await tx.select({ status: products.status }).from(products).where(and(
      eq(products.tenantId, tenantId), eq(products.id, variante.productId),
    )).limit(1);
    if (produto?.status !== 'published') throw new AppError('PRODUCT_NOT_PUBLISHED');

    const preco = await precoVigente(tx, tenantId, input.variantId);
    const [existente] = await tx.select().from(cartItems).where(and(
      eq(cartItems.tenantId, tenantId),
      eq(cartItems.cartId, input.cartId),
      eq(cartItems.variantId, input.variantId),
    )).limit(1);

    if (existente) {
      const [atualizado] = await tx.update(cartItems).set({
        quantity: existente.quantity + input.quantity,
        unitPriceCents: preco.amountCents,
      }).where(and(
        eq(cartItems.tenantId, tenantId), eq(cartItems.id, existente.id),
      )).returning();
      return respostaItem(atualizado!);
    }

    const [linha] = await tx.insert(cartItems).values({
      id: uuidv7(), tenantId, cartId: input.cartId, variantId: input.variantId,
      quantity: input.quantity, unitPriceCents: preco.amountCents,
    }).returning();
    return respostaItem(linha!);
  });
}

export async function itensDoCarrinho(tx: TenantDb, tenantId: string, cartId: string) {
  return tx.select({
    id: cartItems.id,
    variantId: cartItems.variantId,
    quantity: cartItems.quantity,
    unitPriceCents: cartItems.unitPriceCents,
    sku: variants.sku,
    description: variants.description,
  }).from(cartItems)
    .innerJoin(variants, eq(cartItems.variantId, variants.id))
    .where(and(eq(cartItems.tenantId, tenantId), eq(cartItems.cartId, cartId)))
    .orderBy(asc(cartItems.createdAt));
}

export async function buscarCarrinho(tenantId: string, cartId: string) {
  return withTenant(tenantId, async (tx) => {
    const [carrinho] = await tx.select().from(carts).where(and(
      eq(carts.tenantId, tenantId), eq(carts.id, cartId),
    )).limit(1);
    if (!carrinho) throw new AppError('NOT_FOUND', 'Carrinho não encontrado nesta empresa.');
    const itens = await itensDoCarrinho(tx, tenantId, cartId);
    return {
      id: carrinho.id, sessionId: carrinho.sessionId,
      items: itens.map((item) => ({
        id: item.id, variantId: item.variantId, quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
      })),
      totalCents: itens.reduce(
        (total, item) => total + item.quantity * item.unitPriceCents, 0,
      ),
      createdAt: carrinho.createdAt,
    };
  });
}
