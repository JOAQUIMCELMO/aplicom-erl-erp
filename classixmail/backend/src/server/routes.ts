import {
  MESSAGES_PT_BR, RETRYABLE, type ErrorResponse,
} from '@aplicom/base';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigirHomologacao } from '../core/capacidades.js';
import { withTenant } from '../db/client.js';
import {
  anotarMensagem, atualizarClassificacao, buscarMensagem,
  criarClassificacao, criarConta, listarAnexos, listarClassificacoes,
  listarContas, listarMensagens, obterAnexo, obterMensagemCrua,
} from '../domain/arquivador.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import { AppError, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const idParam = z.object({ id: z.uuid() });

const contaEmailSchema = z.object({
  provider: z.string().min(2).max(32),
  providerDisplayName: z.string().min(2).max(80),
  externalAccountRef: z.string().min(1).max(320),
  secretRef: z.string().min(1).max(320),
}).strict();

const regrasClassificacaoSchema = z.object({
  remetentes: z.array(z.string().min(3).max(320)).max(100).optional(),
  dominios: z.array(z.string().min(3).max(253)).max(100).optional(),
  assuntos: z.array(z.string().min(1).max(200)).max(100).optional(),
  palavras: z.array(z.string().min(1).max(200)).max(100).optional(),
}).strict();

const classificacaoSchema = z.object({
  tipo: z.enum(['fabrica', 'pessoa', 'diversos']),
  nomeCurto: z.string().min(2).max(24),
  nomeExibicao: z.string().min(1).max(120).optional(),
  regras: regrasClassificacaoSchema.optional(),
  ativo: z.boolean().optional(),
}).strict();

const classificacaoAtualizacaoSchema = z.object({
  tipo: z.enum(['fabrica', 'pessoa', 'diversos']).optional(),
  nomeCurto: z.string().min(2).max(24).optional(),
  nomeExibicao: z.string().min(1).max(120).optional(),
  regras: regrasClassificacaoSchema.optional(),
  ativo: z.boolean().optional(),
}).strict();

const dataQuery = z.string()
  .refine((valor) => !Number.isNaN(Date.parse(valor)), {
    message: 'Data ISO inválida.',
  })
  .transform((valor) => new Date(valor));

const mensagensQuerySchema = z.object({
  accountId: z.uuid().optional(),
  provider: z.string().min(2).max(32).optional(),
  etiqueta: z.string().min(2).max(24).optional(),
  de: dataQuery.optional(),
  ate: dataQuery.optional(),
  texto: z.string().min(1).max(200).optional(),
  limite: z.coerce.number().int().min(1).max(200).optional(),
  deslocamento: z.coerce.number().int().min(0).optional(),
}).strict();

const anotacaoSchema = z.object({
  classificationId: z.uuid().optional(),
  etiqueta: z.string().min(2).max(24).optional(),
}).strict().refine(
  (valor) => valor.classificationId !== undefined || valor.etiqueta !== undefined,
  { message: 'Informe classificationId ou etiqueta.' },
);

const anexoParam = z.object({
  id: z.uuid(),
  attachmentId: z.uuid(),
});

function nomeDeArquivo(valor: string, fallback: string): string {
  const limpo = valor
    .replace(/[\r\n"\\]/g, '_')
    .replace(/[^\p{L}\p{N}._ -]/gu, '_')
    .trim()
    .slice(0, 160);
  return limpo || fallback;
}

const preferenciaVisualSchema = z.object({
  ambiente: z.string()
    .regex(/^APC-COLOR-(00[1-9]|0[1-4][0-9]|050)$/)
    .nullable(),
  modo: z.enum(['claro', 'escuro']),
});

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
      console.error('[classixmail] erro interno não classificado', {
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

export async function rotasClassixmail(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', app: 'APLICOM_CLASSIXMAIL' }));

  // Arquivador multi-conta: contas, etiquetas, cópia fiel e anexos.
  // Nenhuma rota envia ou entrega caixa de entrada. A sincronização existe
  // apenas para responder 403 enquanto `email.inbox_sync` não for homologada.
  app.post('/api/v1/classixmail/email-accounts', async (request, reply) => {
    const body = contaEmailSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const conta = await withTenant(
      tenantId, (tx) => criarConta(tx, tenantId, body),
    );
    return reply.code(201).send(conta);
  });

  app.get('/api/v1/classixmail/email-accounts', async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarContas(tx, tenantId));
  });

  app.post('/api/v1/classixmail/email-accounts/:id/sync', async () => {
    // O onRequest já bloqueia antes de auth e corpo; esta linha é a segunda
    // barreira caso o hook seja removido por engano.
    exigirHomologacao('email.inbox_sync');
  });

  app.post('/api/v1/classixmail/classifications', async (request, reply) => {
    const body = classificacaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    const classificacao = await withTenant(
      tenantId, (tx) => criarClassificacao(tx, tenantId, body),
    );
    return reply.code(201).send(classificacao);
  });

  app.get('/api/v1/classixmail/classifications', async (request) => {
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarClassificacoes(tx, tenantId));
  });

  app.patch('/api/v1/classixmail/classifications/:id', async (request) => {
    const { id } = idParam.parse(request.params);
    const body = classificacaoAtualizacaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => atualizarClassificacao(tx, tenantId, id, body),
    );
  });

  app.get('/api/v1/classixmail/messages', async (request) => {
    const filtros = mensagensQuerySchema.parse(request.query);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarMensagens(tx, tenantId, filtros));
  });

  app.get('/api/v1/classixmail/messages/:id', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => buscarMensagem(tx, tenantId, id));
  });

  app.get('/api/v1/classixmail/messages/:id/raw', async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    const registro = await withTenant(
      tenantId, (tx) => obterMensagemCrua(tx, tenantId, id),
    );
    const nome = nomeDeArquivo(
      `${registro.externalMessageId}.eml`, 'mensagem.eml',
    );
    return reply
      .type('message/rfc822')
      .header('content-disposition', `inline; filename="${nome}"`)
      .send(registro.rawMessage);
  });

  app.get('/api/v1/classixmail/messages/:id/attachments', async (request) => {
    const { id } = idParam.parse(request.params);
    const { tenantId } = autenticacao(request);
    return withTenant(tenantId, (tx) => listarAnexos(tx, tenantId, id));
  });

  app.get(
    '/api/v1/classixmail/messages/:id/attachments/:attachmentId',
    async (request, reply) => {
      const { id, attachmentId } = anexoParam.parse(request.params);
      const { tenantId } = autenticacao(request);
      const anexo = await withTenant(
        tenantId, (tx) => obterAnexo(tx, tenantId, id, attachmentId),
      );
      const nome = nomeDeArquivo(anexo.filename, 'anexo');
      return reply
        .type(anexo.contentType || 'application/octet-stream')
        .header('content-disposition', `attachment; filename="${nome}"`)
        .send(anexo.content);
    },
  );

  app.patch('/api/v1/classixmail/messages/:id/annotation', async (request) => {
    const { id } = idParam.parse(request.params);
    const body = anotacaoSchema.parse(request.body);
    const { tenantId } = autenticacao(request);
    return withTenant(
      tenantId, (tx) => anotarMensagem(tx, tenantId, id, body),
    );
  });

  app.get('/api/v1/classixmail/visual-preferences', async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => resolverPreferenciaVisual(tx, auth));
  });

  app.put('/api/v1/classixmail/visual-preferences', async (request) => {
    const corpo = preferenciaVisualSchema.parse(request.body);
    const auth = autenticacao(request);
    return withTenant(
      auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, corpo),
    );
  });

  app.delete('/api/v1/classixmail/visual-preferences', async (request) => {
    const auth = autenticacao(request);
    return withTenant(auth.tenantId, (tx) => salvarPreferenciaVisual(tx, auth, {
      ambiente: null, modo: 'claro',
    }));
  });
}
