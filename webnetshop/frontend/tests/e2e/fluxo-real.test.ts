/**
 * E2E pronto: APLICOM Core e backend da WEBNETSHOP reais, cliente tipado do
 * navegador e nenhum segredo no frontend. As credenciais determinísticas abaixo
 * existem somente no processo de teste — nunca no código do aplicativo.
 *
 * Antes de executar: cluster de teste na porta 55432, migrações do Core e do
 * banco `aplicom_webnetshop` aplicadas. Nunca apontar esta suíte para produção.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { executions } from '../../../../aplicom-core/src/db/schema.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { limparCacheToken } from '../../../backend/src/core/client.js';
import { fecharBanco } from '../../../backend/src/db/client.js';
import { app as webnetshopApp } from '../../../backend/src/server/app.js';
import { resetWebnetshopDb } from '../../../backend/tests/helpers/db.js';
import { ApiError } from '../../src/api/http.js';
import { criarClienteWebnetshop } from '../../src/api/webnetshop.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';
import type {
  Categoria, Carrinho, Devolucao, OpcaoFrete, Pedido, Produto, Variante,
} from '../../src/types.js';

const CORE_URL = 'http://127.0.0.1:55467';
const WEBNETSHOP_URL = 'http://127.0.0.1:55468';

type Seed = Awaited<ReturnType<typeof seedFase1>> & {
  webnetshop?: { id: string };
  webnetshopClientId?: string;
  webnetshopClientSecret?: string;
};

let s: Seed;

function comoApiError(erro: unknown): ApiError {
  expect(erro).toBeInstanceOf(ApiError);
  return erro as ApiError;
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1() as Seed;
  await coreApp.listen({ host: '127.0.0.1', port: 55_467 });
  await resetWebnetshopDb();
  limparCacheToken();
  await webnetshopApp.listen({ host: '127.0.0.1', port: 55_468 });
});

afterAll(async () => {
  await webnetshopApp.close();
  await fecharBanco();
  await coreApp.close();
  await adminDb.$client.end();
});

describe('frontend sobre Core e WEBNETSHOP reais', () => {
  it('executa a fatia vertical com o token da pessoa e bloqueios fail-closed', async () => {
    // As credenciais de máquina do backend ficam no servidor de teste.
    expect(s.webnetshopClientId).toBe(process.env.APLICOM_CLIENT_ID);
    expect(s.webnetshopClientSecret).toBe(process.env.APLICOM_CLIENT_SECRET);

    const saude = await fetch(`${WEBNETSHOP_URL}/health`);
    expect(saude.status).toBe(200);
    expect(await saude.json()).toMatchObject({ status: 'ok', app: 'WEBNETSHOP' });

    const coreAuth = criarCoreAuth(CORE_URL);
    const login = await coreAuth.entrar(s.userEmail, s.userPassword, s.empresaA.id);
    expect(login.mfaRequerido).toBe(true);
    expect(login.token).toBeTruthy();
    const token = await coreAuth.verificarMfa(
      login.token, gerarCodigoTotp(s.mfaSecret),
    );
    expect(token).not.toBe(login.token);

    const cliente = criarClienteWebnetshop(WEBNETSHOP_URL, token);
    const sufixo = Date.now().toString(36).toUpperCase();

    // Catálogo com publicação controlada e preço vigente --------------------
    const categoria: Categoria = await cliente.criarCategoria({
      code: `CAT-E2E-${sufixo}`, name: 'Categoria E2E',
    });
    expect(categoria.tenantId).toBe(s.empresaA.id);
    expect((await cliente.listarCategorias()).some((item) => item.id === categoria.id))
      .toBe(true);

    const rascunho: Produto = await cliente.criarProduto({
      code: `PROD-E2E-${sufixo}`, name: 'Produto E2E', categoryId: categoria.id,
    });
    expect(rascunho.status).toBe('draft');
    expect(rascunho.tenantId).toBe(s.empresaA.id);

    const varianteCriada: Variante = await cliente.criarVariante({
      productId: rascunho.id, sku: `SKU-E2E-${sufixo}`, stockOnHand: 7,
    });
    expect(varianteCriada.stockOnHand).toBe(7);
    const preco = await cliente.criarPreco({
      variantId: varianteCriada.id, amountCents: 2_100,
    });
    expect(preco.amountCents).toBe(2_100);

    const carrinho: Carrinho = await cliente.criarCarrinho(`sessao-e2e-${sufixo}`);
    expect(carrinho.sessionId).toBe(`sessao-e2e-${sufixo}`);
    const bloqueioItem = await cliente.adicionarItem(carrinho.id, {
      variantId: varianteCriada.id, quantity: 1,
    }).then(() => null).catch((erro: unknown) => erro);
    expect(comoApiError(bloqueioItem).code).toBe('PRODUCT_NOT_PUBLISHED');

    const produto: Produto = await cliente.publicarProduto(rascunho.id);
    expect(produto.status).toBe('published');
    expect((await cliente.listarProdutos()).some((item) => item.id === produto.id))
      .toBe(true);
    const variantes = await cliente.listarVariantes();
    expect(variantes.some((item) => item.id === varianteCriada.id)).toBe(true);
    expect((await cliente.listarPrecos(varianteCriada.id))[0].amountCents).toBe(2_100);

    const frete: OpcaoFrete = await cliente.criarOpcaoFrete({
      code: `FRETE-E2E-${sufixo}`, description: 'Retirada na loja', amountCents: 500,
    });
    expect((await cliente.listarOpcoesFrete()).some((item) => item.id === frete.id))
      .toBe(true);

    // Carrinho por sessão ----------------------------------------------------
    const item = await cliente.adicionarItem(carrinho.id, {
      variantId: varianteCriada.id, quantity: 3,
    });
    expect(item.quantity).toBe(3);
    expect(item.unitPriceCents).toBe(2_100);
    expect((await cliente.buscarCarrinho(carrinho.id)).totalCents).toBe(6_300);

    // Fail-closed: nenhuma capacidade não publicada é executada --------------
    const quantidadePedidos = (await cliente.listarPedidos()).length;
    const execucoesAntes = (await adminDb.select().from(executions)).filter((registro) =>
      (registro.capabilityCode ?? '').startsWith('payment.')
      || (registro.capabilityCode ?? '').startsWith('shipping.'));
    expect(execucoesAntes).toEqual([]);

    const bloqueioCobranca = await cliente.cobrar({ orderId: 'pedido-inexistente' })
      .then(() => null).catch((erro: unknown) => erro);
    const erroCobranca = comoApiError(bloqueioCobranca);
    expect(erroCobranca.status).toBe(403);
    expect(erroCobranca.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(erroCobranca.capability).toBe('payment.charge');

    const bloqueioEstorno = await cliente.estornar({ orderId: 'pedido-inexistente' })
      .then(() => null).catch((erro: unknown) => erro);
    const erroEstorno = comoApiError(bloqueioEstorno);
    expect(erroEstorno.status).toBe(403);
    expect(erroEstorno.capability).toBe('payment.refund');

    const bloqueioFrete = await cliente.cotarFrete({ shippingOptionId: frete.id })
      .then(() => null).catch((erro: unknown) => erro);
    const erroFrete = comoApiError(bloqueioFrete);
    expect(erroFrete.status).toBe(403);
    expect(erroFrete.capability).toBe('shipping.quote');

    expect((await cliente.listarPedidos()).length).toBe(quantidadePedidos);
    expect((await adminDb.select().from(executions)).filter((registro) =>
      (registro.capabilityCode ?? '').startsWith('payment.')
      || (registro.capabilityCode ?? '').startsWith('shipping.'))).toEqual([]);

    // Checkout atômico, idempotente e confirmado por email.send --------------
    const chave = `chk-e2e-${sufixo}`;
    const pedido: Pedido = await cliente.finalizarCheckout({
      cartId: carrinho.id, idempotencyKey: chave,
      shippingOptionId: frete.id, channel: 'loja',
    });
    expect(pedido.status).toBe('pending_payment');
    expect(pedido.subtotalCents).toBe(6_300);
    expect(pedido.shippingCents).toBe(500);
    expect(pedido.totalCents).toBe(6_800);
    expect(pedido.items[0].sku).toBe(varianteCriada.sku);
    expect(pedido.notifications).toHaveLength(1);
    expect(pedido.notifications[0].executionId).toBeTruthy();
    expect(pedido.notifications[0].traceId).toBeTruthy();
    expect(pedido.notifications[0].idempotencyKey)
      .toBe(`webnetshop-pedido-${pedido.id}-confirm`);
    expect((await cliente.buscarPedido(pedido.id)).id).toBe(pedido.id);

    const execucoesEmail = (await adminDb.select().from(executions))
      .filter((registro) => registro.capabilityCode === 'email.send');
    expect(execucoesEmail.length).toBeGreaterThan(0);

    const repeticao: Pedido = await cliente.finalizarCheckout({
      cartId: carrinho.id, idempotencyKey: chave,
    });
    expect(repeticao.id).toBe(pedido.id);
    expect(repeticao.notifications).toHaveLength(1);
    expect((await adminDb.select().from(executions))
      .filter((registro) => registro.capabilityCode === 'email.send'))
      .toHaveLength(execucoesEmail.length);

    const saldoAposCheckout = (await cliente.listarVariantes())
      .find((item) => item.id === varianteCriada.id);
    expect(saldoAposCheckout?.stockOnHand).toBe(4);

    // Cancelamento com estoque compensatório e devolução aprovada -----------
    const cancelado = await cliente.cancelarPedido(pedido.id, 'atendente-e2e');
    expect(cancelado.status).toBe('cancelled');
    const saldoAposCancelamento = (await cliente.listarVariantes())
      .find((item) => item.id === varianteCriada.id);
    expect(saldoAposCancelamento?.stockOnHand).toBe(7);

    const segundoPedido: Pedido = await cliente.finalizarCheckout({
      cartId: carrinho.id, idempotencyKey: `chk-e2e-2-${sufixo}`,
    });
    expect(segundoPedido.id).not.toBe(pedido.id);
    const devolucao: Devolucao = await cliente.criarDevolucao({
      orderId: segundoPedido.id, reason: 'Produto com defeito',
      items: [{ variantId: varianteCriada.id, quantity: 1 }],
    });
    expect(devolucao.status).toBe('requested');
    const aprovada: Devolucao = await cliente.aprovarDevolucao(
      devolucao.id, 'gestor-e2e',
    );
    expect(aprovada.status).toBe('approved');
    expect(aprovada.stockRestored).toBe(true);

    const relatorio = await cliente.relatorioVendas(
      new Date(Date.now() - 86_400_000).toISOString(),
      new Date(Date.now() + 86_400_000).toISOString(),
      'channel',
    );
    expect(relatorio.groupBy).toBe('channel');
    expect(relatorio.orderCount).toBeGreaterThan(0);
    expect(relatorio.totalCents).toBeGreaterThan(0);

    // Nenhuma capacidade a homologar gerou execução; logout revoga o token --
    expect((await adminDb.select().from(executions)).filter((registro) =>
      (registro.capabilityCode ?? '').startsWith('payment.')
      || (registro.capabilityCode ?? '').startsWith('shipping.'))).toEqual([]);
    await coreAuth.sair(token);
    const depoisDoLogout = await coreApp.inject({
      method: 'POST',
      url: '/api/v1/services/execute',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        capability: 'email.send',
        parameters: { message: 'após logout' },
      },
    });
    expect(depoisDoLogout.statusCode).toBe(401);
  });
});
