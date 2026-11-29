import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigirHomologacao } from '../core/capacidades.js';
import { withTenant } from '../db/client.js';
import { buscarCarrinho, adicionarItem, criarCarrinho } from '../domain/carts.js';
import {
  criarCategoria, criarOpcaoFrete, criarPreco, criarProduto, criarVariante,
  listarCategorias, listarOpcoesFrete, listarPrecos, listarProdutos, listarVariantes,
  publicarProduto,
} from '../domain/catalog.js';
import {
  buscarPedido, cancelarPedido, finalizarCheckout, listarPedidos,
} from '../domain/checkout.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import { relatorioVendas, type Agrupamento } from '../domain/reports.js';
import { aprovarDevolucao, criarDevolucao } from '../domain/returns.js';
import { AppError, envelopeErro, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const PREFIXO = '/api/v1/webnetshop';
const idParam = z.object({ id: z.uuid() }).strict();
const dataIso = z.string().min(1)
  .refine((valor) => !Number.isNaN(Date.parse(valor)), {
    message: 'A data deve ser uma string ISO válida.',
  })
  .transform((valor) => new Date(valor));

// Nenhum schema aceita credencial de cartão, token de gateway, chave de API,
// URL de fornecedor, webhook ou upload binário.
const categoriaSchema = z.object({
  code: z.string().min(1).max(60),
  name: z.string().min(2).max(160),
  parentId: z.uuid().optional(),
}).strict();

const produtoSchema = z.object({
  code: z.string().min(1).max(60),
  name: z.string().min(2).max(160),
  categoryId: z.uuid().optional(),
  description: z.string().max(1000).optional(),
  status: z.enum(['draft', 'published']).optional(),
}).strict();

const varianteSchema = z.object({
  productId: z.uuid(),
  sku: z.string().min(1).max(60),
  description: z.string().max(500).optional(),
  stockOnHand: z.number().int().nonnegative(),
}).strict();

const precoSchema = z.object({
  variantId: z.uuid(),
  amountCents: z.number().int().nonnegative(),
  validFrom: dataIso.optional(),
}).strict();

const freteSchema = z.object({
  code: z.string().min(1).max(60),
  description: z.string().min(2).max(200),
  amountCents: z.number().int().nonnegative(),
  active: z.boolean().optional(),
}).strict();

const carrinhoSchema = z.object({ sessionId: z.string().min(1).max(120).optional() }).strict();

const itemCarrinhoSchema = z.object({
  variantId: z.uuid(),
  quantity: z.number().int().positive(),
}).strict();

const checkoutSchema = z.object({
  cartId: z.uuid(),
  idempotencyKey: z.string().min(4).max(160),
  shippingOptionId: z.uuid().optional(),
  channel: z.string().min(1).max(60).optional(),
}).strict();

const acaoSchema = z.object({ actor: z.string().min(1).max(120) }).strict();

const devolucaoSchema = z.object({
  orderId: z.uuid(),
  reason: z.string().min(2).max(500),
  items: z.array(z.object({
    variantId: z.uuid(), quantity: z.number().int().positive(),
  }).strict()).min(1).max(100),
}).strict();

const relatorioQuery = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  groupBy: z.enum(['product', 'channel', 'day']),
}).strict();

const precosQuery = z.object({ variantId: z.uuid() }).strict();

const preferenciaVisualSchema = z.object({
  ambiente: z.string()
    .regex(/^APC-COLOR-(00[1-9]|0[1-4][0-9]|050)$/)
    .nullable(),
  modo: z.enum(['claro', 'escuro']),
}).strict();

function erroDoCliente(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidato = error as { statusCode?: unknown; code?: unknown };
  return (
    typeof candidato.statusCode === 'number'
    && candidato.statusCode >= 400
    && candidato.statusCode < 500
  ) || (
    typeof candidato.code === 'string' && candidato.code.startsWith('FST_')
  );
}

export function installErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    let appError: AppError;
    if (isAppError(error)) {
      appError = error;
    } else if (error instanceof z.ZodError) {
      appError = new AppError('INVALID_REQUEST', undefined, {
        campos: error.issues.map((issue) => issue.path.join('.')),
      });
    } else if (erroDoCliente(error)) {
      appError = new AppError('INVALID_REQUEST');
    } else {
      console.error('[webnetshop] erro interno não classificado', {
        traceId: request.traceId ?? '',
      });
      appError = new AppError('INTERNAL_ERROR');
    }
    return reply.code(appError.statusCode).send(
      envelopeErro(appError, request.traceId ?? ''),
    );
  });

  app.setNotFoundHandler((request, reply) => reply.code(404).send(
    envelopeErro(new AppError('NOT_FOUND'), request.traceId ?? ''),
  ));
}

export async function rotasWebnetshop(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'WEBNETSHOP' }));

  // Catálogo -----------------------------------------------------------------
  app.post(`${PREFIXO}/categories`, async (request, reply) => {
    const body = categoriaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarCategoria(tenantId, body));
  });
  app.get(`${PREFIXO}/categories`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarCategorias(tenantId);
  });

  app.post(`${PREFIXO}/products`, async (request, reply) => {
    const body = produtoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarProduto(tenantId, body));
  });
  app.get(`${PREFIXO}/products`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarProdutos(tenantId);
  });
  app.post(`${PREFIXO}/products/:id/publish`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return publicarProduto(tenantId, id);
  });

  app.post(`${PREFIXO}/variants`, async (request, reply) => {
    const body = varianteSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarVariante(tenantId, body));
  });
  app.get(`${PREFIXO}/variants`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarVariantes(tenantId);
  });

  app.post(`${PREFIXO}/prices`, async (request, reply) => {
    const body = precoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarPreco(tenantId, body));
  });
  app.get(`${PREFIXO}/prices`, async (request) => {
    const { variantId } = precosQuery.parse(request.query);
    const { tenantId } = autenticacao(request);
    return listarPrecos(tenantId, variantId);
  });

  app.post(`${PREFIXO}/shipping-options`, async (request, reply) => {
    const body = freteSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarOpcaoFrete(tenantId, body));
  });
  app.get(`${PREFIXO}/shipping-options`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarOpcoesFrete(tenantId);
  });

  // Carrinho e checkout -------------------------------------------------------
  app.post(`${PREFIXO}/carts`, async (request, reply) => {
    const body = carrinhoSchema.parse(request.body ?? {});
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarCarrinho(tenantId, body.sessionId));
  });
  app.post(`${PREFIXO}/carts/:id/items`, async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = itemCarrinhoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await adicionarItem(tenantId, { ...body, cartId: id }));
  });
  app.get(`${PREFIXO}/carts/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return buscarCarrinho(tenantId, id);
  });

  app.post(`${PREFIXO}/checkout`, async (request, reply) => {
    const body = checkoutSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const resultado = await finalizarCheckout(tenantId, body, request.traceId);
    return reply.code(resultado.replay ? 200 : 201).send(resultado.pedido);
  });

  app.get(`${PREFIXO}/orders`, async (request) => {
    const { tenantId } = autenticacao(request);
    return listarPedidos(tenantId);
  });
  app.get(`${PREFIXO}/orders/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return buscarPedido(tenantId, id);
  });
  app.post(`${PREFIXO}/orders/:id/cancel`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return cancelarPedido(tenantId, id, actor);
  });

  // Devoluções ----------------------------------------------------------------
  app.post(`${PREFIXO}/returns`, async (request, reply) => {
    const body = devolucaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return reply.code(201).send(await criarDevolucao(tenantId, body));
  });
  app.post(`${PREFIXO}/returns/:id/approve`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return aprovarDevolucao(tenantId, id, actor);
  });

  // Relatórios derivados de pedidos do tenant ---------------------------------
  app.get(`${PREFIXO}/reports/sales`, async (request) => {
    const { from, to, groupBy } = relatorioQuery.parse(request.query);
    const inicio = new Date(from);
    const fim = new Date(to);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || fim <= inicio) {
      throw new AppError('INVALID_REQUEST', 'Informe um intervalo válido para o relatório.');
    }
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => relatorioVendas(
      tx, tenantId, inicio, fim, groupBy as Agrupamento,
    ));
  });

  // COLOR STUDIO -------------------------------------------------------------
  app.get(`${PREFIXO}/visual-preferences`, async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => resolverPreferenciaVisual(tx, auth));
  });

  app.put(`${PREFIXO}/visual-preferences`, async (request) => {
    const corpo = preferenciaVisualSchema.parse(request.body);
    const auth = autenticacao(request);
    return withTenant(
      auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, corpo),
    );
  });

  app.delete(`${PREFIXO}/visual-preferences`, async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, {
      ambiente: null, modo: 'claro',
    }));
  });

  // Fail-closed total: nenhuma leitura de corpo, chamada ao Core, gravação em
  // executions ou mudança de estado. Nem mesmo payload com credenciais falsas.
  app.post(`${PREFIXO}/payments/charge`, async () => {
    exigirHomologacao('payment.charge');
  });
  app.post(`${PREFIXO}/payments/refund`, async () => {
    exigirHomologacao('payment.refund');
  });
  app.post(`${PREFIXO}/shipping/quotes`, async () => {
    exigirHomologacao('shipping.quote');
  });

  // Nenhuma rota de webhook de fornecedor ou consulta externa é registrada.
}
