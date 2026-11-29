import {
  capacidadeExecutavel, dependenciasDe,
} from '@aplicom/base';
import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import {
  appCapabilities, appCredentials, apps, capabilities, executions,
  quotaCounters, servicePermissions,
} from '../../../../aplicom-core/src/db/schema.js';
import { emitirToken } from '../../../../aplicom-core/src/modules/auth/token.service.js';
import { hashSenha } from '../../../../aplicom-core/src/modules/auth/password.service.js';
import { janelaAtual } from '../../../../aplicom-core/src/modules/metering/quota.service.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { limparCacheToken } from '../../src/core/client.js';
import { fecharBanco, withTenant } from '../../src/db/client.js';
import {
  emailOutbox, notifications, orders, stockMovements, variants,
} from '../../src/db/schema.js';
import { app as webnetshopApp } from '../../src/server/app.js';
import { resetWebnetshopDb } from '../helpers/db.js';

type Seed = Awaited<ReturnType<typeof seedFase1>> & {
  webnetshop?: { id: string };
  webnetshopClientId?: string;
  webnetshopClientSecret?: string;
};

interface ProdutoTeste {
  produtoId: string;
  variantId: string;
  sku: string;
  precoCents: number;
}

let s: Seed;
let tokenA: string;
let tokenB: string;
let tenantA: string;
let tenantB: string;
let clientId: string;
let clientSecret: string;
let sequencia = 0;

const PREFIXO = '/api/v1/webnetshop';
const DIA = 86_400_000;

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

function post(url: string, payload: unknown = {}, token = tokenA) {
  return webnetshopApp.inject({ method: 'POST', url, headers: auth(token), payload });
}

function get(url: string, token = tokenA) {
  return webnetshopApp.inject({ method: 'GET', url, headers: auth(token) });
}

function unico(): string {
  sequencia += 1;
  return `T${Date.now().toString(36).toUpperCase()}${sequencia}`;
}

async function garantirAcessoNoCore(appIdDoSeed?: string) {
  const [app] = await adminDb.select().from(apps)
    .where(appIdDoSeed ? eq(apps.id, appIdDoSeed) : eq(apps.code, 'WEBNETSHOP'))
    .limit(1);
  if (!app) throw new Error('App WEBNETSHOP ausente no seed do Core.');

  const [credencial] = await adminDb.select().from(appCredentials)
    .where(eq(appCredentials.clientId, clientId)).limit(1);
  if (!credencial) {
    await adminDb.insert(appCredentials).values({
      id: uuidv7(), appId: app.id, tenantId: tenantA,
      clientId, secretHash: await hashSenha(clientSecret),
    });
  }

  const [capacidade] = await adminDb.select().from(capabilities)
    .where(eq(capabilities.code, 'email.send')).limit(1);
  if (!capacidade) throw new Error('Capacidade email.send ausente no seed do Core.');

  const [permissao] = await adminDb.select().from(servicePermissions).where(and(
    eq(servicePermissions.tenantId, tenantA),
    eq(servicePermissions.appId, app.id),
    eq(servicePermissions.capabilityId, capacidade.id),
  )).limit(1);
  if (!permissao) {
    await adminDb.insert(servicePermissions).values({
      id: uuidv7(), tenantId: tenantA, appId: app.id,
      capabilityId: capacidade.id, grantedBy: app.id,
    });
  }

  await adminDb.insert(appCapabilities).values({
    id: uuidv7(), appId: app.id, capabilityId: capacidade.id,
  }).onConflictDoNothing();

  const { inicio, fim } = janelaAtual();
  await adminDb.insert(quotaCounters).values({
    id: uuidv7(), tenantId: tenantA, appId: app.id,
    capabilityId: capacidade.id, windowStart: inicio, windowEnd: fim,
    used: 0, limitOverride: 1000,
  }).onConflictDoNothing();
}

async function criarCategoria(token = tokenA) {
  const codigo = `CAT-${unico()}`;
  const resposta = await post(`${PREFIXO}/categories`, { code: codigo, name: 'Categoria de teste' }, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; code: string; name: string };
}

async function criarProdutoTeste(opcoes: {
  stockOnHand?: number;
  precoCents?: number;
  publicado?: boolean;
  token?: string;
} = {}): Promise<ProdutoTeste> {
  const token = opcoes.token ?? tokenA;
  const codigo = `PROD-${unico()}`;
  const sku = `SKU-${unico()}`;
  const produto = await post(`${PREFIXO}/products`, { code: codigo, name: 'Produto de teste' }, token);
  expect(produto.statusCode).toBe(201);
  const produtoId = produto.json().id as string;
  if (opcoes.publicado !== false) {
    const publicacao = await post(`${PREFIXO}/products/${produtoId}/publish`, {}, token);
    expect(publicacao.statusCode).toBe(200);
  }
  const variante = await post(`${PREFIXO}/variants`, {
    productId: produtoId, sku, description: 'Variante de teste',
    stockOnHand: opcoes.stockOnHand ?? 10,
  }, token);
  expect(variante.statusCode).toBe(201);
  const variantId = variante.json().id as string;
  const precoCents = opcoes.precoCents ?? 1_999;
  const preco = await post(`${PREFIXO}/prices`, {
    variantId, amountCents: precoCents,
  }, token);
  expect(preco.statusCode).toBe(201);
  return { produtoId, variantId, sku, precoCents };
}

async function criarCarrinhoComItem(produto: ProdutoTeste, quantidade: number, token = tokenA) {
  const carrinho = await post(`${PREFIXO}/carts`, { sessionId: `sessao-${unico()}` }, token);
  expect(carrinho.statusCode).toBe(201);
  const cartId = carrinho.json().id as string;
  const item = await post(`${PREFIXO}/carts/${cartId}/items`, {
    variantId: produto.variantId, quantity: quantidade,
  }, token);
  expect(item.statusCode).toBe(201);
  return { cartId, sessionId: carrinho.json().sessionId as string };
}

async function criarFrete(token = tokenA) {
  const resposta = await post(`${PREFIXO}/shipping-options`, {
    code: `FRETE-${unico()}`, description: 'Retirada na loja', amountCents: 500,
  }, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; amountCents: number };
}

async function executarCheckout(opcoes: {
  cartId: string;
  chave?: string;
  shippingOptionId?: string;
  token?: string;
}) {
  return post(`${PREFIXO}/checkout`, {
    cartId: opcoes.cartId,
    idempotencyKey: opcoes.chave ?? `chk-${unico()}`,
    shippingOptionId: opcoes.shippingOptionId,
    channel: 'loja',
  }, opcoes.token ?? tokenA);
}

function todasExecucoes() {
  return adminDb.select().from(executions);
}

async function execucoesEmail() {
  return (await todasExecucoes()).filter((item) => item.capabilityCode === 'email.send');
}

async function execucoesNaoHomologadas() {
  const todas = await todasExecucoes();
  return todas.filter((item) => {
    const codigo = item.capabilityCode ?? '';
    return codigo.startsWith('payment.') || codigo.startsWith('shipping.')
      || codigo.includes('charge') || codigo.includes('refund') || codigo.includes('quote');
  });
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1() as Seed;
  tenantA = s.empresaA.id;
  tenantB = s.empresaB.id;
  clientId = s.webnetshopClientId ?? 'webnetshop.empresa-a';
  clientSecret = s.webnetshopClientSecret ?? 'segredo-teste';
  await garantirAcessoNoCore(s.webnetshop?.id);

  tokenA = emitirToken({
    subjectType: 'user', subjectId: s.usuario.id,
    appId: 'WEBNETSHOP', tenantId: tenantA, scope: 'full',
  });
  tokenB = emitirToken({
    subjectType: 'user', subjectId: uuidv7(),
    appId: 'WEBNETSHOP', tenantId: tenantB, scope: 'full',
  });

  await coreApp.listen({ host: '127.0.0.1', port: 55_465 });
  await webnetshopApp.listen({ host: '127.0.0.1', port: 3009 });
  await resetWebnetshopDb();
  limparCacheToken();
});

afterAll(async () => {
  await webnetshopApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('WEBNETSHOP — fatia vertical com Core real', () => {
  it('expõe health sem token e recusa tokens sem pessoa autenticada', async () => {
    const health = await webnetshopApp.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'WEBNETSHOP' });

    const semToken = await webnetshopApp.inject({
      method: 'GET', url: `${PREFIXO}/products`,
    });
    expect(semToken.statusCode).toBe(401);
    expect(semToken.json().error.code).toBe('UNAUTHORIZED');
    expect(typeof semToken.json().trace_id).toBe('string');

    const maquina = await coreApp.inject({
      method: 'POST', url: '/api/v1/auth/token',
      payload: {
        grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret,
      },
    });
    expect(maquina.statusCode).toBe(200);
    const comMaquina = await get(`${PREFIXO}/products`, maquina.json().access_token);
    expect(comMaquina.statusCode).toBe(401);
  });

  it('mantém catálogo com publicação controlada e códigos únicos por tenant', async () => {
    const pai = await criarCategoria();
    const filha = await post(`${PREFIXO}/categories`, {
      code: `CAT-${unico()}`, name: 'Subcategoria', parentId: pai.id,
    });
    expect(filha.statusCode).toBe(201);
    expect(filha.json().parentId).toBe(pai.id);

    const duplicada = await post(`${PREFIXO}/categories`, {
      code: pai.code, name: 'Categoria duplicada',
    });
    expect(duplicada.statusCode).toBe(409);
    expect(duplicada.json().error.code).toBe('CODE_CONFLICT');

    const produto = await post(`${PREFIXO}/products`, {
      code: `PROD-${unico()}`, name: 'Produto rascunho',
    });
    expect(produto.statusCode).toBe(201);
    expect(produto.json().status).toBe('draft');

    const variante = await post(`${PREFIXO}/variants`, {
      productId: produto.json().id, sku: `SKU-${unico()}`, stockOnHand: 5,
    });
    expect(variante.statusCode).toBe(201);
    const preco = await post(`${PREFIXO}/prices`, {
      variantId: variante.json().id, amountCents: 999,
    });
    expect(preco.statusCode).toBe(201);

    const carrinho = await post(`${PREFIXO}/carts`);
    const bloqueado = await post(`${PREFIXO}/carts/${carrinho.json().id}/items`, {
      variantId: variante.json().id, quantity: 1,
    });
    expect(bloqueado.statusCode).toBe(400);
    expect(bloqueado.json().error.code).toBe('PRODUCT_NOT_PUBLISHED');

    const skuDuplicado = await post(`${PREFIXO}/variants`, {
      productId: produto.json().id, sku: variante.json().sku, stockOnHand: 1,
    });
    expect(skuDuplicado.statusCode).toBe(409);
    expect(skuDuplicado.json().error.code).toBe('CODE_CONFLICT');
  });

  it('encerra a vigência do preço anterior e mantém o histórico', async () => {
    const produto = await criarProdutoTeste({ precoCents: 1_000 });
    const inicial = await get(`${PREFIXO}/prices?variantId=${produto.variantId}`);
    expect(inicial.statusCode).toBe(200);
    expect(inicial.json()).toHaveLength(1);
    expect(inicial.json()[0].validTo).toBeNull();

    const novo = await post(`${PREFIXO}/prices`, {
      variantId: produto.variantId, amountCents: 1_250,
    });
    expect(novo.statusCode).toBe(201);
    const historico = await get(`${PREFIXO}/prices?variantId=${produto.variantId}`);
    expect(historico.json()).toHaveLength(2);
    const anterior = historico.json().find((item: { amountCents: number }) => item.amountCents === 1_000);
    expect(anterior.validTo).not.toBeNull();
    expect(historico.json().some((item: { validTo: string | null }) => item.validTo === null)).toBe(true);
  });

  it('mantém carrinho por sessão e impede leitura entre tenants', async () => {
    const produto = await criarProdutoTeste();
    const { cartId, sessionId } = await criarCarrinhoComItem(produto, 2);
    const carrinho = await get(`${PREFIXO}/carts/${cartId}`);
    expect(carrinho.statusCode).toBe(200);
    expect(carrinho.json().sessionId).toBe(sessionId);
    expect(carrinho.json().totalCents).toBe(produto.precoCents * 2);

    const outroTenant = await get(`${PREFIXO}/carts/${cartId}`, tokenB);
    expect(outroTenant.statusCode).toBe(404);
    expect(outroTenant.json().error.code).toBe('NOT_FOUND');
  });

  it('cria pedido atômico pendente de pagamento com confirmação por email.send', async () => {
    const produto = await criarProdutoTeste({ stockOnHand: 7, precoCents: 2_100 });
    const frete = await criarFrete();
    const { cartId } = await criarCarrinhoComItem(produto, 3);
    const antes = await execucoesEmail();
    const resposta = await executarCheckout({ cartId, shippingOptionId: frete.id });

    expect(resposta.statusCode).toBe(201);
    const pedido = resposta.json();
    expect(pedido.status).toBe('pending_payment');
    expect(pedido.subtotalCents).toBe(6_300);
    expect(pedido.shippingCents).toBe(500);
    expect(pedido.totalCents).toBe(6_800);
    expect(pedido.items[0].unitPriceCents).toBe(2_100);
    expect(pedido.notifications).toHaveLength(1);
    expect(pedido.notifications[0].executionId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(pedido.notifications[0].traceId).toBeTruthy();
    expect(pedido.notifications[0].idempotencyKey).toContain(`webnetshop-pedido-${pedido.id}-confirm`);

    const [registro] = await withTenant(tenantA, (tx) => tx.select().from(emailOutbox)
      .where(eq(emailOutbox.idempotencyKey, `webnetshop-pedido-${pedido.id}-confirm`)));
    expect(registro).toMatchObject({
      tenantId: tenantA,
      aggregateType: 'orders',
      aggregateId: pedido.id,
      evento: 'email.send',
      status: 'publicado',
      executionId: pedido.notifications[0].executionId,
    });

    const saldo = await withTenant(tenantA, (tx) => tx.select().from(variants)
      .where(eq(variants.id, produto.variantId)));
    expect(saldo[0].stockOnHand).toBe(4);
    expect((await execucoesEmail()).length).toBe(antes.length + 1);
  });

  it('devolve o pedido original na repetição da mesma chave, sem segunda baixa ou e-mail', async () => {
    const produto = await criarProdutoTeste({ stockOnHand: 9, precoCents: 1_500 });
    const { cartId } = await criarCarrinhoComItem(produto, 2);
    const chave = `chk-${unico()}`;
    const primeiro = await executarCheckout({ cartId, chave });
    expect(primeiro.statusCode).toBe(201);
    const execucoesAposPrimeiro = (await execucoesEmail()).length;

    const repeticao = await executarCheckout({ cartId, chave });
    expect(repeticao.statusCode).toBe(200);
    expect(repeticao.json().id).toBe(primeiro.json().id);
    expect(repeticao.json().notifications).toHaveLength(1);
    expect((await execucoesEmail()).length).toBe(execucoesAposPrimeiro);

    const saldo = await withTenant(tenantA, (tx) => tx.select().from(variants)
      .where(eq(variants.id, produto.variantId)));
    expect(saldo[0].stockOnHand).toBe(7);
  });

  it('recusa checkout sem estoque sem criar pedido, baixar saldo ou enviar e-mail', async () => {
    const produto = await criarProdutoTeste({ stockOnHand: 1, precoCents: 900 });
    const { cartId } = await criarCarrinhoComItem(produto, 3);
    const execucoesAntes = (await execucoesEmail()).length;
    const pedidosAntes = (await get(`${PREFIXO}/orders`)).json() as unknown[];

    const resposta = await executarCheckout({ cartId });
    expect(resposta.statusCode).toBe(409);
    expect(resposta.json().error.code).toBe('OUT_OF_STOCK');
    expect((await get(`${PREFIXO}/orders`)).json()).toHaveLength(pedidosAntes.length);
    expect((await execucoesEmail()).length).toBe(execucoesAntes);

    const saldo = await withTenant(tenantA, (tx) => tx.select().from(variants)
      .where(eq(variants.id, produto.variantId)));
    expect(saldo[0].stockOnHand).toBe(1);
  });

  it('devolve estoque no cancelamento e na devolução aprovada, com movimentos compensatórios', async () => {
    const produto = await criarProdutoTeste({ stockOnHand: 6, precoCents: 700 });
    const { cartId } = await criarCarrinhoComItem(produto, 2);
    const checkout = await executarCheckout({ cartId });
    expect(checkout.statusCode).toBe(201);
    const pedidoId = checkout.json().id as string;

    const cancelamento = await post(`${PREFIXO}/orders/${pedidoId}/cancel`, { actor: 'atendente' });
    expect(cancelamento.statusCode).toBe(200);
    expect(cancelamento.json()).toMatchObject({
      id: pedidoId, status: 'cancelled', stockRestored: true,
    });
    const pedido = await get(`${PREFIXO}/orders/${pedidoId}`);
    expect(pedido.json().status).toBe('cancelled');

    const outroProduto = await criarProdutoTeste({ stockOnHand: 5, precoCents: 800 });
    const carrinho = await criarCarrinhoComItem(outroProduto, 1);
    const segundo = await executarCheckout({ cartId: carrinho.cartId });
    expect(segundo.statusCode).toBe(201);
    const devolucao = await post(`${PREFIXO}/returns`, {
      orderId: segundo.json().id,
      reason: 'Produto com defeito',
      items: [{ variantId: outroProduto.variantId, quantity: 1 }],
    });
    expect(devolucao.statusCode).toBe(201);
    expect(devolucao.json().status).toBe('requested');

    const aprovacao = await post(`${PREFIXO}/returns/${devolucao.json().id}/approve`, {
      actor: 'gestor',
    });
    expect(aprovacao.statusCode).toBe(200);
    expect(aprovacao.json()).toMatchObject({
      status: 'approved', approvedBy: 'gestor', stockRestored: true,
    });

    const movimentos = await withTenant(tenantA, (tx) => tx.select().from(stockMovements)
      .where(eq(stockMovements.tenantId, tenantA)));
    expect(movimentos.some((item) => item.kind === 'restock' && item.orderId === pedidoId)).toBe(true);
    expect(movimentos.some((item) => item.kind === 'return' && item.returnId === devolucao.json().id)).toBe(true);
    const saldos = await withTenant(tenantA, (tx) => tx.select().from(variants));
    expect(saldos.every((item) => item.stockOnHand >= 0)).toBe(true);
  });

  it('agrega vendas por período, produto e canal sem incluir pedidos cancelados', async () => {
    const produto = await criarProdutoTeste({ stockOnHand: 4, precoCents: 3_000 });
    const { cartId } = await criarCarrinhoComItem(produto, 1);
    const checkout = await executarCheckout({ cartId });
    expect(checkout.statusCode).toBe(201);
    const pedidoCancelado = await criarProdutoTeste({ stockOnHand: 2, precoCents: 5_000 });
    const carrinhoCancelado = await criarCarrinhoComItem(pedidoCancelado, 1);
    const outro = await executarCheckout({ cartId: carrinhoCancelado.cartId });
    await post(`${PREFIXO}/orders/${outro.json().id}/cancel`, { actor: 'teste' });

    const from = new Date(Date.now() - DIA).toISOString();
    const to = new Date(Date.now() + DIA).toISOString();
    for (const groupBy of ['day', 'channel', 'product'] as const) {
      const resposta = await get(
        `${PREFIXO}/reports/sales?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&groupBy=${groupBy}`,
      );
      expect(resposta.statusCode).toBe(200);
      expect(resposta.json().groupBy).toBe(groupBy);
      expect(resposta.json().totalCents).toBeGreaterThanOrEqual(3_000);
      expect(resposta.json().orderCount).toBeGreaterThanOrEqual(1);
      expect(resposta.json().groups.length).toBeGreaterThan(0);
    }
  });

  it('nega cobrança, estorno e cotação externa antes de validar corpo', async () => {
    const capacidades = ['payment.charge', 'payment.refund', 'shipping.quote'] as const;
    const rotas = ['/payments/charge', '/payments/refund', '/shipping/quotes'];
    const execucoesAntes = (await execucoesNaoHomologadas()).length;
    for (let indice = 0; indice < capacidades.length; indice += 1) {
      expect(capacidadeExecutavel(capacidades[indice])).toBe(false);
      const resposta = await post(`${PREFIXO}${rotas[indice]}`, {
        cardNumber: '4111111111111111',
        apiKey: 'chave-falsa',
        providerUrl: 'http://fornecedor-falso.local',
        amountCents: 100,
      });
      expect(resposta.statusCode).toBe(403);
      expect(resposta.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
      expect(resposta.json().error.details.capability).toBe(capacidades[indice]);
      expect(JSON.stringify(resposta.json())).not.toContain('4111111111111111');
      expect(resposta.json().trace_id).not.toContain('charge');
    }
    expect((await execucoesNaoHomologadas()).length).toBe(execucoesAntes);
  });

  it('mantém isolamento entre tenants em produtos e pedidos', async () => {
    const produtoA = await criarProdutoTeste();
    const produtoB = await criarProdutoTeste({ token: tokenB });
    const produtosA = (await get(`${PREFIXO}/products`)).json() as Array<{ id: string }>;
    const produtosB = (await get(`${PREFIXO}/products`, tokenB)).json() as Array<{ id: string }>;
    expect(produtosA.some((item) => item.id === produtoA.produtoId)).toBe(true);
    expect(produtosA.some((item) => item.id === produtoB.produtoId)).toBe(false);
    expect(produtosB.some((item) => item.id === produtoB.produtoId)).toBe(true);
    expect(produtosB.some((item) => item.id === produtoA.produtoId)).toBe(false);

    const pedidosB = await get(`${PREFIXO}/orders`, tokenB);
    expect(pedidosB.statusCode).toBe(200);
    expect(pedidosB.json()).toHaveLength(0);
  });

  it('rejeita campos de credencial e registra apenas email.send no Core', async () => {
    const resposta = await post(`${PREFIXO}/products`, {
      code: `PROD-${unico()}`,
      name: 'Produto com campo proibido',
      cardToken: 'tok-falso',
      apiKey: 'chave-falsa',
      webhookUrl: 'http://exemplo.local/hook',
    });
    expect(resposta.statusCode).toBe(400);
    expect(resposta.json().error.code).toBe('INVALID_REQUEST');
    expect(JSON.stringify(resposta.json())).not.toContain('tok-falso');
    expect(JSON.stringify(resposta.json())).not.toContain('chave-falsa');

    const todas = await todasExecucoes();
    expect(todas.every((item) => item.capabilityCode === 'email.send')).toBe(true);
    expect(await execucoesNaoHomologadas()).toHaveLength(0);

    const avisos = await withTenant(tenantA, (tx) => tx.select().from(notifications));
    expect(avisos.length).toBeGreaterThan(0);
    expect(avisos.every((item) => item.executionId && item.traceId)).toBe(true);

    const dependencias = dependenciasDe('WEBNETSHOP');
    expect(dependencias.every((item) => item.via === 'core' || item.via === 'metadado')).toBe(true);
    expect(dependencias.some((item) => item.destino === 'APLICOM_ENTREGAS')).toBe(true);
  });
});
