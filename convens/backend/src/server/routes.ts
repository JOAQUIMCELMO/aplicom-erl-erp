import {
  MESSAGES_PT_BR, RETRYABLE, type ErrorResponse,
} from '@aplicom/base';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigirHomologacao } from '../core/capacidades.js';
import { withTenant } from '../db/client.js';
import { alterarDisponibilidade, criarItemCatalogo, listarItensCatalogo } from '../domain/catalog.js';
import {
  anonimizarContato, buscarContato, criarContato, listarContatos,
  vincularOportunidade,
} from '../domain/contacts.js';
import {
  adicionarTag, atribuirConversa, buscarConversa, criarConversa, encerrarConversa,
  listarConversas, listarEventos, listarMensagens, listarTags, registrarMensagem,
} from '../domain/conversations.js';
import { notificarConversa } from '../domain/notifications.js';
import {
  buscarPedidoPorId, criarPedido, listarPedidos,
} from '../domain/orders.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import { AppError, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const PREFIXO = '/api/v1/convens';
const idParam = z.object({ id: z.uuid() }).strict();
const acaoSchema = z.object({ actor: z.string().min(1).max(120) }).strict();
const atribuicaoSchema = z.object({
  operator: z.string().min(1).max(120),
  actor: z.string().min(1).max(120),
}).strict();

// Nenhum schema abaixo aceita token de API, credencial de provedor ou dado de cartão.
const contatoSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.email(),
  phone: z.string().min(8).max(20),
  tipo: z.enum(['cliente', 'empresa_compradora']),
  origem: z.string().min(2).max(120),
  consentimento: z.boolean(),
}).strict();

const oportunidadeSchema = z.object({
  oportunidadeRef: z.string().min(2).max(120),
  actor: z.string().min(1).max(120),
}).strict();

const conversaSchema = z.object({
  contactId: z.uuid(),
  channel: z.enum(['whatsapp', 'email']),
  assunto: z.string().min(2).max(200),
}).strict();

const tagSchema = z.object({
  tag: z.string().min(1).max(120),
  actor: z.string().min(1).max(120),
}).strict();

const mensagemSchema = z.object({
  body: z.string().min(1).max(4000),
  actor: z.string().min(1).max(120),
}).strict();

const notificacaoSchema = z.object({
  message: z.string().max(4000).optional(),
}).strict();

const catalogoSchema = z.object({
  sku: z.string().min(2).max(60),
  name: z.string().min(2).max(120),
  amountCents: z.number().int().positive(),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  available: z.boolean().default(true),
}).strict();

const disponibilidadeSchema = z.object({
  available: z.boolean(),
  actor: z.string().min(1).max(120),
}).strict();

const pedidoSchema = z.object({
  conversationId: z.uuid(),
  items: z.array(z.object({
    sku: z.string().min(2).max(60),
    quantity: z.number().int().positive(),
  }).strict()).min(1),
  actor: z.string().min(1).max(120),
}).strict();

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
      console.error('[convens] erro interno não classificado', {
        traceId: request.traceId ?? '',
      });
      appError = new AppError('INTERNAL_ERROR');
    }

    const corpo: ErrorResponse = {
      success: false,
      error: {
        code: appError.code,
        message: appError.message === `Erro ${appError.code}.`
          ? MESSAGES_PT_BR[appError.code]
          : appError.message,
        retryable: RETRYABLE[appError.code],
        details: appError.details,
      },
      trace_id: request.traceId ?? '',
    };
    return reply.code(appError.statusCode).send(corpo);
  });
}

export async function rotasConvens(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM_CONVENS' }));

  // Contatos ----------------------------------------------------------------
  app.post(`${PREFIXO}/contacts`, async (request, reply) => {
    const body = contatoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const contato = await withTenant(
      tenantId, (tx) => criarContato(tx, tenantId, body),
    );
    return reply.code(201).send(contato);
  });

  app.get(`${PREFIXO}/contacts`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarContatos(tx, tenantId));
  });

  app.get(`${PREFIXO}/contacts/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => buscarContato(tx, tenantId, id));
  });

  app.post(`${PREFIXO}/contacts/:id/anonimizar`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => anonimizarContato(tx, tenantId, id, actor),
    );
  });

  app.post(`${PREFIXO}/contacts/:id/vincular-oportunidade`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = oportunidadeSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => vincularOportunidade(
      tx, tenantId, id, body.oportunidadeRef, body.actor,
    ));
  });

  // Conversas ---------------------------------------------------------------
  app.post(`${PREFIXO}/conversations`, async (request, reply) => {
    const body = conversaSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const conversa = await withTenant(
      tenantId, (tx) => criarConversa(tx, tenantId, body),
    );
    return reply.code(201).send(conversa);
  });

  app.get(`${PREFIXO}/conversations`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarConversas(tx, tenantId));
  });

  app.get(`${PREFIXO}/conversations/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => buscarConversa(tx, tenantId, id));
  });

  app.post(`${PREFIXO}/conversations/:id/assign`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { operator, actor } = atribuicaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => atribuirConversa(
      tx, tenantId, id, operator, actor,
    ));
  });

  app.post(`${PREFIXO}/conversations/:id/close`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { actor } = acaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => encerrarConversa(tx, tenantId, id, actor),
    );
  });

  app.get(`${PREFIXO}/conversations/:id/events`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarEventos(tx, tenantId, id));
  });

  app.post(`${PREFIXO}/conversations/:id/tags`, async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = tagSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const tag = await withTenant(tenantId, (tx) => adicionarTag(
      tx, tenantId, id, body.tag, body.actor,
    ));
    return reply.code(201).send(tag);
  });

  app.get(`${PREFIXO}/conversations/:id/tags`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarTags(tx, tenantId, id));
  });

  app.post(`${PREFIXO}/conversations/:id/messages`, async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = mensagemSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const mensagem = await withTenant(tenantId, (tx) => registrarMensagem(
      tx, tenantId, id, body.body,
    ));
    return reply.code(201).send(mensagem);
  });

  app.get(`${PREFIXO}/conversations/:id/messages`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarMensagens(tx, tenantId, id));
  });

  // D17: WhatsApp e integração "tipo Bolten" estão a homologar. A rota não
  // valida corpo, não chama o Core, não grava mensagem nem altera a conversa.
  app.post(`${PREFIXO}/conversations/:id/enviar-whatsapp`, async () => {
    exigirHomologacao('whatsapp.send');
  });

  app.post(`${PREFIXO}/conversations/:id/notificar-email`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = notificacaoSchema.parse(request.body ?? {});
    const { tenantId } = autenticacao(request);
    return notificarConversa(tenantId, id, request.traceId, body.message);
  });

  // Catálogo ----------------------------------------------------------------
  app.post(`${PREFIXO}/catalog-items`, async (request, reply) => {
    const body = catalogoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const item = await withTenant(
      tenantId, (tx) => criarItemCatalogo(tx, tenantId, body),
    );
    return reply.code(201).send(item);
  });

  app.get(`${PREFIXO}/catalog-items`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarItensCatalogo(tx, tenantId));
  });

  app.post(`${PREFIXO}/catalog-items/:id/disponibilidade`, async (request) => {
    const { id } = idParam.parse(request.params);
    const body = disponibilidadeSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => alterarDisponibilidade(
      tx, tenantId, id, body.available,
    ));
  });

  // Pedidos -----------------------------------------------------------------
  app.post(`${PREFIXO}/orders`, async (request, reply) => {
    const body = pedidoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const pedido = await withTenant(
      tenantId, (tx) => criarPedido(tx, tenantId, body),
    );
    return reply.code(201).send(pedido);
  });

  app.get(`${PREFIXO}/orders`, async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarPedidos(tx, tenantId));
  });

  app.get(`${PREFIXO}/orders/:id`, async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => buscarPedidoPorId(tx, tenantId, id));
  });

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

  // D17: payment.charge está a homologar. Nenhuma cobrança é confirmada.
  app.post(`${PREFIXO}/orders/:id/charge`, async () => {
    exigirHomologacao('payment.charge');
  });

  // Nenhuma rota /webhooks existe: eventos externos não são simulados e
  // nenhuma capacidade de mensageria/pagamento a homologar é executada.
}
