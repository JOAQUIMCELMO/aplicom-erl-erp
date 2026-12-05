import {
  MESSAGES_PT_BR, RETRYABLE, type ErrorResponse,
} from '@aplicom/base';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sincronizarImapNoCore, provisionarSegredoImap } from '../core/client.js';
import { withTenant } from '../db/client.js';
import {
  adicionarViewer, anotarMensagem, atualizarClassificacao, atualizarCursorConta,
  buscarMensagem,
  criarClassificacao, criarConta, garantirDono, listarAnexos, listarClassificacoes,
  listarContas, listarMensagens, listarViewers, obterAnexo, obterMensagemCrua,
  registrarMensagem, removerViewer,
} from '../domain/arquivador.js';
import { interpretarMime } from '../domain/mime.js';
import {
  resolverPreferenciaVisual, salvarPreferenciaVisual,
} from '../domain/preferenciasVisuais.js';
import { AppError, isAppError } from '../errors.js';
import { autenticacao } from './types.js';

const idParam = z.object({ id: z.uuid() });

const contaEmailSchema = z.object({
  provider: z.string().min(2).max(32).optional(),
  providerDisplayName: z.string().min(2).max(80).optional(),
  externalAccountRef: z.string().min(1).max(320).optional(),
  imapHost: z.string().min(1).max(253),
  imapPort: z.number().int().min(1).max(65_535),
  imapSecure: z.boolean(),
  imapUsername: z.string().min(1).max(320),
  mailbox: z.string().min(1).max(120).optional(),
  password: z.string().min(1).max(1024),
}).strict();

const viewerSchema = z.object({
  userId: z.uuid(),
}).strict();

const viewerParam = z.object({
  id: z.uuid(),
  userId: z.uuid(),
});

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

/** Só uma pessoa pode ser dona de conta, provisionar segredo e autorizar leitores. */
function exigirPessoa(auth: ReturnType<typeof autenticacao>): void {
  if (auth.subjectType !== 'user') {
    throw new AppError(
      'NOT_ENTITLED',
      'Somente uma pessoa pode cadastrar contas, sincronizar ou autorizar leitores.',
    );
  }
}

/** O ciphertext do segredo fica no banco; a API devolve só metadados da conta. */
function semSegredo<T extends { secretRef?: string }>(conta: T): Omit<T, 'secretRef'> {
  const { secretRef: _ignorado, ...resto } = conta;
  return resto;
}

function lerCursor(valor: string | null): { uidValidity: number; lastUid: number } | null {
  if (!valor) return null;
  const [validade, ultimo] = valor.split(':');
  const uidValidity = Number(validade);
  const lastUid = Number(ultimo);
  if (!Number.isSafeInteger(uidValidity) || !Number.isSafeInteger(lastUid)) return null;
  if (uidValidity <= 0 || lastUid < 0) return null;
  return { uidValidity, lastUid };
}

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
  // Nenhuma rota envia ou entrega caixa de entrada. O acervo pertence à
  // empresa; cada conta tem um dono que sincroniza e autoriza leitores.
  app.post('/api/v1/classixmail/email-accounts', async (request, reply) => {
    const body = contaEmailSchema.parse(request.body);
    const auth = autenticacao(request);
    exigirPessoa(auth);

    // A senha vai em claro somente por TLS até o Core e nunca é persistida
    // no CLASSIXMAIL: o aplicativo guarda apenas a referência v2 do segredo.
    const secretRef = await provisionarSegredoImap(auth, body.password);
    const conta = await withTenant(auth.tenantId, (tx) => criarConta(tx, auth.tenantId, {
      provider: body.provider ?? 'imap',
      providerDisplayName: body.providerDisplayName ?? body.imapHost,
      externalAccountRef: body.externalAccountRef ?? body.imapUsername,
      secretRef,
      ownerUserId: auth.subjectId,
      imapHost: body.imapHost,
      imapPort: body.imapPort,
      imapSecure: body.imapSecure,
      imapUsername: body.imapUsername,
      mailbox: body.mailbox ?? 'INBOX',
    }));
    return reply.code(201).send(semSegredo(conta));
  });

  app.get('/api/v1/classixmail/email-accounts', async (request) => {
    const auth = autenticacao(request);
    return withTenant(
      auth.tenantId,
      (tx) => listarContas(tx, auth.tenantId, auth.subjectId),
    );
  });

  app.get('/api/v1/classixmail/email-accounts/:id/viewers', async (request) => {
    const { id } = idParam.parse(request.params);
    const auth = autenticacao(request);
    exigirPessoa(auth);
    return withTenant(
      auth.tenantId,
      (tx) => listarViewers(tx, auth.tenantId, id, auth.subjectId),
    );
  });

  app.post('/api/v1/classixmail/email-accounts/:id/viewers', async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const body = viewerSchema.parse(request.body);
    const auth = autenticacao(request);
    exigirPessoa(auth);
    const viewer = await withTenant(
      auth.tenantId,
      (tx) => adicionarViewer(tx, auth.tenantId, id, auth.subjectId, body.userId),
    );
    return reply.code(201).send(viewer);
  });

  app.delete('/api/v1/classixmail/email-accounts/:id/viewers/:userId', async (request) => {
    const { id, userId } = viewerParam.parse(request.params);
    const auth = autenticacao(request);
    exigirPessoa(auth);
    return withTenant(
      auth.tenantId,
      (tx) => removerViewer(tx, auth.tenantId, id, auth.subjectId, userId),
    );
  });

  app.post('/api/v1/classixmail/email-accounts/:id/sync', async (request) => {
    const { id } = idParam.parse(request.params);
    const auth = autenticacao(request);
    exigirPessoa(auth);

    // Primeira barreira de propriedade antes de qualquer chamada externa.
    const conta = await withTenant(
      auth.tenantId,
      (tx) => garantirDono(tx, auth.tenantId, id, auth.subjectId),
    );
    if (!conta.imapHost || !conta.imapPort || !conta.imapUsername) {
      throw new AppError('INVALID_REQUEST', 'Conta sem configuração IMAP completa.');
    }

    const cursor = lerCursor(conta.lastSyncCursor);
    let startUid = cursor ? cursor.lastUid + 1 : 1;
    let uidValidityEsperado = cursor?.uidValidity ?? null;

    const pedirLote = () => sincronizarImapNoCore({
      host: conta.imapHost!,
      port: conta.imapPort!,
      secure: conta.imapSecure,
      username: conta.imapUsername!,
      secretRef: conta.secretRef,
      mailbox: conta.mailbox,
      startUid,
      limit: 25,
    });

    let lote = await pedirLote();

    // UIDVALIDITY mudou: o servidor recriou a caixa; recomeça do zero.
    if (
      uidValidityEsperado !== null
      && lote.data
      && Number(lote.data.uidValidity) !== uidValidityEsperado
    ) {
      startUid = 1;
      lote = await pedirLote();
    }

    const resumo = { fetched: 0, created: 0, hasMore: false, lastUid: 0 };
    for (let rodada = 0; rodada < 5; rodada += 1) {
      const dados = lote.data as {
        uidValidity?: number;
        lastUid?: number;
        hasMore?: boolean;
        messages?: Array<{ uid: number; rawBase64: string }>;
      } | null;
      if (lote.status !== 'completed' || !dados) {
        throw new AppError('CONNECTOR_UNAVAILABLE', 'O Core não concluiu a leitura IMAP.');
      }
      const uidValidity = Number(dados.uidValidity);
      if (!Number.isSafeInteger(uidValidity) || uidValidity <= 0) {
        throw new AppError('CONNECTOR_UNAVAILABLE', 'O Core não informou UIDVALIDITY.');
      }
      uidValidityEsperado = uidValidity;

      const mensagens = Array.isArray(dados.messages) ? dados.messages : [];
      for (const item of mensagens) {
        const raw = Buffer.from(item.rawBase64, 'base64');
        const mime = interpretarMime(raw);
        const gravada = await withTenant(auth.tenantId, (tx) => registrarMensagem(
          tx,
          auth.tenantId,
          id,
          {
            externalMessageId: `imap:${uidValidity}:${item.uid}`,
            raw,
            subject: mime.subject,
            fromAddress: mime.fromAddress,
            fromName: mime.fromName,
            toAddresses: mime.toAddresses,
            ccAddresses: mime.ccAddresses,
            sentAt: mime.sentAt,
            receivedAt: mime.sentAt,
            bodyText: mime.bodyText,
            bodyHtml: mime.bodyHtml,
            headers: mime.headers,
            anexos: mime.anexos,
          },
        ));
        resumo.fetched += 1;
        if (gravada.criada) resumo.created += 1;
      }

      const lastUid = Number(dados.lastUid);
      if (!Number.isSafeInteger(lastUid) || lastUid < 0) {
        throw new AppError('CONNECTOR_UNAVAILABLE', 'O Core não informou o último UID.');
      }
      resumo.lastUid = lastUid;
      await withTenant(auth.tenantId, (tx) => atualizarCursorConta(
        tx,
        auth.tenantId,
        id,
        auth.subjectId,
        `${uidValidity}:${lastUid}`,
      ));

      resumo.hasMore = Boolean(dados.hasMore);
      if (!resumo.hasMore) break;

      startUid = lastUid + 1;
      lote = await pedirLote();
    }

    return resumo;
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
    const auth = autenticacao(request);
    return withTenant(
      auth.tenantId,
      (tx) => listarMensagens(tx, auth.tenantId, auth.subjectId, filtros),
    );
  });

  app.get('/api/v1/classixmail/messages/:id', async (request) => {
    const { id } = idParam.parse(request.params);
    const auth = autenticacao(request);
    return withTenant(
      auth.tenantId,
      (tx) => buscarMensagem(tx, auth.tenantId, auth.subjectId, id),
    );
  });

  app.get('/api/v1/classixmail/messages/:id/raw', async (request, reply) => {
    const { id } = idParam.parse(request.params);
    const auth = autenticacao(request);
    const registro = await withTenant(
      auth.tenantId,
      (tx) => obterMensagemCrua(tx, auth.tenantId, auth.subjectId, id),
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
    const auth = autenticacao(request);
    return withTenant(
      auth.tenantId,
      (tx) => listarAnexos(tx, auth.tenantId, auth.subjectId, id),
    );
  });

  app.get(
    '/api/v1/classixmail/messages/:id/attachments/:attachmentId',
    async (request, reply) => {
      const { id, attachmentId } = anexoParam.parse(request.params);
      const auth = autenticacao(request);
      const anexo = await withTenant(
        auth.tenantId,
        (tx) => obterAnexo(tx, auth.tenantId, auth.subjectId, id, attachmentId),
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
    const auth = autenticacao(request);
    return withTenant(
      auth.tenantId,
      (tx) => anotarMensagem(tx, auth.tenantId, auth.subjectId, id, body),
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
