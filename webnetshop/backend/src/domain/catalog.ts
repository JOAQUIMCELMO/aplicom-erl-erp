import {
  and, desc, eq, gt, isNull, lte, or,
} from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import {
  categories, prices, products, shippingOptions, variants, webnetshopEvents,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { exigirPaiValido, semConflitoDeCodigo } from './hierarchy.js';

function respostaCategoria(linha: typeof categories.$inferSelect) {
  return {
    id: linha.id, code: linha.code, name: linha.name,
    parentId: linha.parentId, tenantId: linha.tenantId, createdAt: linha.createdAt,
  };
}

function respostaProduto(linha: typeof products.$inferSelect) {
  return {
    id: linha.id, code: linha.code, name: linha.name,
    categoryId: linha.categoryId, status: linha.status,
    tenantId: linha.tenantId, createdAt: linha.createdAt,
  };
}

function respostaVariante(linha: typeof variants.$inferSelect) {
  return {
    id: linha.id, productId: linha.productId, sku: linha.sku,
    description: linha.description, stockOnHand: linha.stockOnHand,
    createdAt: linha.createdAt,
  };
}

function respostaPreco(linha: typeof prices.$inferSelect) {
  return {
    id: linha.id, variantId: linha.variantId, amountCents: linha.amountCents,
    validFrom: linha.validFrom, validTo: linha.validTo, createdAt: linha.createdAt,
  };
}

function respostaFrete(linha: typeof shippingOptions.$inferSelect) {
  return {
    id: linha.id, code: linha.code, description: linha.description,
    amountCents: linha.amountCents, active: linha.active,
    tenantId: linha.tenantId, createdAt: linha.createdAt,
  };
}

export async function criarCategoria(tenantId: string, input: {
  code: string; name: string; parentId?: string;
}) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    await exigirPaiValido(tx, tenantId, input.parentId);
    const [linha] = await tx.insert(categories).values({
      id: uuidv7(), tenantId, code: input.code, name: input.name,
      parentId: input.parentId ?? null,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar categoria.');
    return respostaCategoria(linha);
  }));
}

export async function listarCategorias(tenantId: string) {
  return withTenant(tenantId, async (tx) => (await tx.select().from(categories)
    .where(eq(categories.tenantId, tenantId))
    .orderBy(desc(categories.createdAt))).map(respostaCategoria));
}

export async function criarProduto(tenantId: string, input: {
  code: string; name: string; categoryId?: string; description?: string; status?: string;
}) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    if (input.categoryId) {
      const [categoria] = await tx.select({ id: categories.id }).from(categories).where(and(
        eq(categories.tenantId, tenantId), eq(categories.id, input.categoryId),
      )).limit(1);
      if (!categoria) throw new AppError('NOT_FOUND', 'Categoria não encontrada nesta empresa.');
    }
    const [linha] = await tx.insert(products).values({
      id: uuidv7(), tenantId, code: input.code, name: input.name,
      categoryId: input.categoryId ?? null,
      description: input.description ?? null,
      status: input.status ?? 'draft',
    }).returning();
    if (!linha) throw new Error('Falha ao registrar produto.');
    await tx.insert(webnetshopEvents).values({
      id: uuidv7(), tenantId, entityType: 'product', entityId: linha.id,
      type: 'created', metadata: { code: linha.code, status: linha.status },
    });
    return respostaProduto(linha);
  }));
}

export async function publicarProduto(tenantId: string, productId: string) {
  return withTenant(tenantId, async (tx) => {
    const [linha] = await tx.update(products)
      .set({ status: 'published' })
      .where(and(eq(products.tenantId, tenantId), eq(products.id, productId)))
      .returning();
    if (!linha) throw new AppError('NOT_FOUND', 'Produto não encontrado.');
    await tx.insert(webnetshopEvents).values({
      id: uuidv7(), tenantId, entityType: 'product', entityId: productId,
      type: 'published', metadata: { code: linha.code },
    });
    return respostaProduto(linha);
  });
}

export async function listarProdutos(tenantId: string) {
  return withTenant(tenantId, async (tx) => (await tx.select().from(products)
    .where(eq(products.tenantId, tenantId))
    .orderBy(desc(products.createdAt))).map(respostaProduto));
}

export async function criarVariante(tenantId: string, input: {
  productId: string; sku: string; description?: string; stockOnHand: number;
}) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    const [produto] = await tx.select({ id: products.id }).from(products).where(and(
      eq(products.tenantId, tenantId), eq(products.id, input.productId),
    )).limit(1);
    if (!produto) throw new AppError('NOT_FOUND', 'Produto não encontrado nesta empresa.');
    const [linha] = await tx.insert(variants).values({
      id: uuidv7(), tenantId, productId: input.productId, sku: input.sku,
      description: input.description ?? null, stockOnHand: input.stockOnHand,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar variante.');
    return respostaVariante(linha);
  }));
}

export async function listarVariantes(tenantId: string) {
  return withTenant(tenantId, async (tx) => (await tx.select().from(variants)
    .where(eq(variants.tenantId, tenantId))
    .orderBy(desc(variants.createdAt))).map(respostaVariante));
}

/** Preço vigente: início <= agora < fim. Nunca é usado preço salvo no carrinho. */
export async function precoVigente(
  tx: TenantDb,
  tenantId: string,
  variantId: string,
  agora = new Date(),
) {
  const [linha] = await tx.select().from(prices).where(and(
    eq(prices.tenantId, tenantId),
    eq(prices.variantId, variantId),
    lte(prices.validFrom, agora),
    or(gt(prices.validTo, agora), isNull(prices.validTo)),
  )).orderBy(desc(prices.validFrom)).limit(1);
  if (!linha) {
    throw new AppError('INVALID_REQUEST', 'Não há preço vigente para esta variante.');
  }
  return linha;
}

export async function criarPreco(tenantId: string, input: {
  variantId: string; amountCents: number; validFrom?: Date;
}) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    const [variante] = await tx.select({ id: variants.id }).from(variants).where(and(
      eq(variants.tenantId, tenantId), eq(variants.id, input.variantId),
    )).limit(1);
    if (!variante) throw new AppError('NOT_FOUND', 'Variante não encontrada nesta empresa.');
    const validFrom = input.validFrom ?? new Date();
    await tx.update(prices).set({ validTo: validFrom }).where(and(
      eq(prices.tenantId, tenantId),
      eq(prices.variantId, input.variantId),
      isNull(prices.validTo),
    ));
    const [linha] = await tx.insert(prices).values({
      id: uuidv7(), tenantId, variantId: input.variantId,
      amountCents: input.amountCents, validFrom,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar preço.');
    return respostaPreco(linha);
  }));
}

export async function listarPrecos(tenantId: string, variantId: string) {
  return withTenant(tenantId, async (tx) => (await tx.select().from(prices)
    .where(and(eq(prices.tenantId, tenantId), eq(prices.variantId, variantId)))
    .orderBy(desc(prices.validFrom))).map(respostaPreco));
}

export async function criarOpcaoFrete(tenantId: string, input: {
  code: string; description: string; amountCents: number; active?: boolean;
}) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    const [linha] = await tx.insert(shippingOptions).values({
      id: uuidv7(), tenantId, code: input.code, description: input.description,
      amountCents: input.amountCents, active: input.active ?? true,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar opção de entrega.');
    return respostaFrete(linha);
  }));
}

export async function listarOpcoesFrete(tenantId: string) {
  return withTenant(tenantId, async (tx) => (await tx.select().from(shippingOptions)
    .where(eq(shippingOptions.tenantId, tenantId))
    .orderBy(desc(shippingOptions.createdAt))).map(respostaFrete));
}

export async function produtoPublicado(
  tx: TenantDb,
  tenantId: string,
  productId: string,
): Promise<boolean> {
  const [produto] = await tx.select({ status: products.status }).from(products).where(and(
    eq(products.tenantId, tenantId), eq(products.id, productId),
  )).limit(1);
  return produto?.status === 'published';
}
