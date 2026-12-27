import { randomUUID } from 'node:crypto';
import { TRACE_ID_PATTERN } from '@aplicom/base';
import {
  instalarCabecalhosSeguranca, instalarCors, instalarLimiteTaxa,
  type HttpApp, type HttpRequest,
} from './http.js';
import { verificarToken } from '../auth/token.js';
import { AppError } from '../errors.js';

const PUBLIC_PATHS = new Set(['/health']);

export async function traceHook(request: HttpRequest): Promise<void> {
  const cabecalho = request.headers['x-trace-id'];
  const valor = typeof cabecalho === 'string' && TRACE_ID_PATTERN.test(cabecalho)
    ? cabecalho
    : randomUUID();
  request.traceId = valor;
}

export function installMiddlewares(app: HttpApp): void {
  instalarCabecalhosSeguranca(app);
  instalarCors(app, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  app.addHook('onRequest', traceHook);

  instalarLimiteTaxa(app, { max: 100, janelaMs: 60_000 }, () => new AppError('RATE_LIMITED'));

  // A antiga barreira local de `email.inbox_sync` foi removida: a decisão é do
  // Core/PDP. Uma capacidade `draft` devolve CAPABILITY_NOT_PUBLISHED e nenhuma
  // mensagem é gravada; o ERLMail apenas propaga o erro.
  app.addHook('preHandler', async (request) => {
    const caminho = request.url.split('?')[0] ?? '';
    if (PUBLIC_PATHS.has(caminho)) return;

    const header = request.headers.authorization;
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
      throw new AppError('UNAUTHORIZED');
    }
    request.auth = await verificarToken(header.slice('Bearer '.length));
  });
}
