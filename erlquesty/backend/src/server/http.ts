import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS' | 'HEAD';
export type HookName = 'onRequest' | 'preHandler';

export interface HttpRequest {
  method: string;
  /** URL completa (caminho + query string), como recebida do cliente. */
  url: string;
  /** Apenas o caminho normalizado, sem query string. */
  path: string;
  headers: IncomingHttpHeaders;
  body: unknown;
  params: Record<string, string>;
  query: Record<string, string | string[]>;
  ip: string;
  traceId: string;
}

export class HttpReply {
  statusCode = 200;
  sent = false;
  body: unknown = undefined;
  readonly headers: Record<string, string> = {};

  code(status: number): this {
    this.statusCode = status;
    return this;
  }

  status(status: number): this {
    return this.code(status);
  }

  header(name: string, value: string): this {
    this.headers[name.toLowerCase()] = value;
    return this;
  }

  type(contentType: string): this {
    return this.header('content-type', contentType);
  }

  send(payload?: unknown): this {
    this.body = payload;
    this.sent = true;
    return this;
  }
}

export type HookHandler = (request: HttpRequest, reply: HttpReply) => void | Promise<void>;
export type RouteHandler = (request: HttpRequest, reply: HttpReply) => unknown | Promise<unknown>;
export type ErrorHandler = (
  error: unknown,
  request: HttpRequest,
  reply: HttpReply,
) => unknown | Promise<unknown>;
export type NotFoundHandler = (
  request: HttpRequest,
  reply: HttpReply,
) => unknown | Promise<unknown>;
export type HttpPlugin = (app: HttpApp) => void | Promise<void>;

export interface RouteOptions {
  onRequest?: HookHandler | HookHandler[];
  preHandler?: HookHandler | HookHandler[];
}

export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string) {
    super(code);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

interface RotaRegistrada {
  method: string;
  segmentos: string[];
  handler: RouteHandler;
  onRequest: HookHandler[];
  preHandler: HookHandler[];
}

export interface HttpAppOptions {
  bodyLimit?: number;
}

export interface ListenOptions {
  host?: string;
  port: number;
}

export interface InjectOptions {
  method: string;
  url: string;
  headers?: Record<string, string>;
  payload?: unknown;
}

export interface InjectResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  payload: string;
  rawPayload: Buffer;
  json<T = any>(): T;
}

export interface CorsOptions {
  origin?: boolean | string | string[];
  methods?: string[];
  allowedHeaders?: string[];
  credentials?: boolean;
}

export interface RateLimitOptions {
  max: number;
  janelaMs: number;
}

interface EntradaRequisicao {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  rawBody: Buffer;
  ip: string;
  erroLeitura?: HttpError;
}

interface RespostaInterna {
  statusCode: number;
  headers: Record<string, string>;
  body: Buffer;
}

const LIMITE_PADRAO = 1_048_576;

function normalizarCaminho(caminho: string): string {
  if (caminho.length > 1 && caminho.endsWith('/')) return caminho.slice(0, -1);
  return caminho.length === 0 ? '/' : caminho;
}

function separarSegmentos(caminho: string): string[] {
  const normalizado = normalizarCaminho(caminho);
  return normalizado === '/' ? [] : normalizado.split('/').filter((parte) => parte.length > 0);
}

function analisarUrl(url: string): { path: string; query: Record<string, string | string[]> } {
  const parsed = new URL(url, 'http://localhost');
  const query: Record<string, string | string[]> = {};
  for (const [chave, valor] of parsed.searchParams) {
    const atual = query[chave];
    if (atual === undefined) query[chave] = valor;
    else if (Array.isArray(atual)) atual.push(valor);
    else query[chave] = [atual, valor];
  }
  return { path: normalizarCaminho(parsed.pathname), query };
}

function decodificarSegmento(valor: string): string {
  try {
    return decodeURIComponent(valor);
  } catch {
    return valor;
  }
}

function parsearCorpo(raw: Buffer, headers: IncomingHttpHeaders, bodyLimit: number): unknown {
  if (raw.length === 0) return undefined;
  if (raw.length > bodyLimit) throw new HttpError(413, 'PAYLOAD_TOO_LARGE');
  const contentLength = headers['content-length'];
  if (typeof contentLength === 'string' && Number(contentLength) > bodyLimit) {
    throw new HttpError(413, 'PAYLOAD_TOO_LARGE');
  }
  const contentType = (String(headers['content-type'] ?? '').split(';')[0] ?? '')
    .trim()
    .toLowerCase();
  if (contentType === '' || contentType === 'application/json' || contentType.endsWith('+json')) {
    try {
      return JSON.parse(raw.toString('utf8')) as unknown;
    } catch {
      throw new HttpError(400, 'INVALID_JSON');
    }
  }
  if (contentType === 'application/x-www-form-urlencoded') {
    return Object.fromEntries(new URLSearchParams(raw.toString('utf8')));
  }
  if (contentType.startsWith('text/')) return raw.toString('utf8');
  throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE');
}

function corpoErroPadrao(request: HttpRequest, code: string, message: string): unknown {
  return {
    success: false,
    error: { code, message, retryable: false, details: null },
    trace_id: request.traceId ?? '',
  };
}

export class HttpApp {
  private readonly rotas: RotaRegistrada[] = [];
  private readonly hooks: Record<HookName, HookHandler[]> = { onRequest: [], preHandler: [] };
  private errorHandler: ErrorHandler | undefined;
  private notFoundHandler: NotFoundHandler | undefined;
  private server: Server | undefined;
  private readonly bodyLimit: number;

  constructor(options: HttpAppOptions = {}) {
    this.bodyLimit = options.bodyLimit ?? LIMITE_PADRAO;
  }

  get(path: string, handler: RouteHandler): this;
  get(path: string, options: RouteOptions, handler: RouteHandler): this;
  get(path: string, arg2: RouteHandler | RouteOptions, arg3?: RouteHandler): this {
    return this.adicionarRota('GET', path, arg2, arg3);
  }

  post(path: string, handler: RouteHandler): this;
  post(path: string, options: RouteOptions, handler: RouteHandler): this;
  post(path: string, arg2: RouteHandler | RouteOptions, arg3?: RouteHandler): this {
    return this.adicionarRota('POST', path, arg2, arg3);
  }

  put(path: string, handler: RouteHandler): this;
  put(path: string, options: RouteOptions, handler: RouteHandler): this;
  put(path: string, arg2: RouteHandler | RouteOptions, arg3?: RouteHandler): this {
    return this.adicionarRota('PUT', path, arg2, arg3);
  }

  patch(path: string, handler: RouteHandler): this;
  patch(path: string, options: RouteOptions, handler: RouteHandler): this;
  patch(path: string, arg2: RouteHandler | RouteOptions, arg3?: RouteHandler): this {
    return this.adicionarRota('PATCH', path, arg2, arg3);
  }

  delete(path: string, handler: RouteHandler): this;
  delete(path: string, options: RouteOptions, handler: RouteHandler): this;
  delete(path: string, arg2: RouteHandler | RouteOptions, arg3?: RouteHandler): this {
    return this.adicionarRota('DELETE', path, arg2, arg3);
  }

  private adicionarRota(
    method: string,
    path: string,
    arg2: RouteHandler | RouteOptions,
    arg3?: RouteHandler,
  ): this {
    let handler: RouteHandler;
    let options: RouteOptions = {};
    if (typeof arg2 === 'function') {
      handler = arg2;
    } else {
      options = arg2;
      if (!arg3) throw new Error('Manipulador de rota ausente.');
      handler = arg3;
    }
    const normalizar = (valor?: HookHandler | HookHandler[]): HookHandler[] => {
      if (valor === undefined) return [];
      return Array.isArray(valor) ? valor : [valor];
    };
    this.rotas.push({
      method,
      segmentos: separarSegmentos(path),
      handler,
      onRequest: normalizar(options.onRequest),
      preHandler: normalizar(options.preHandler),
    });
    return this;
  }

  addHook(nome: HookName, handler: HookHandler): this {
    this.hooks[nome].push(handler);
    return this;
  }

  setErrorHandler(handler: ErrorHandler): this {
    this.errorHandler = handler;
    return this;
  }

  setNotFoundHandler(handler: NotFoundHandler): this {
    this.notFoundHandler = handler;
    return this;
  }

  async register(plugin: HttpPlugin): Promise<this> {
    await plugin(this);
    return this;
  }

  private encontrarRota(
    method: string,
    path: string,
  ): { rota: RotaRegistrada; params: Record<string, string> } | undefined {
    const segmentos = separarSegmentos(path);
    for (const rota of this.rotas) {
      if (rota.method !== method) continue;
      if (rota.segmentos.length !== segmentos.length) continue;
      const params: Record<string, string> = {};
      let casa = true;
      for (let i = 0; i < segmentos.length; i += 1) {
        const definido = rota.segmentos[i] ?? '';
        const recebido = segmentos[i] ?? '';
        if (definido.startsWith(':')) {
          params[definido.slice(1)] = decodificarSegmento(recebido);
        } else if (definido !== recebido) {
          casa = false;
          break;
        }
      }
      if (casa) return { rota, params };
    }
    return undefined;
  }

  private async finalizar(reply: HttpReply): Promise<RespostaInterna> {
    const headers: Record<string, string> = { ...reply.headers };
    const payload = reply.body;
    let body: Buffer;
    if (payload === undefined) {
      body = Buffer.alloc(0);
    } else if (Buffer.isBuffer(payload)) {
      body = payload;
      if (!headers['content-type']) headers['content-type'] = 'application/octet-stream';
    } else if (payload instanceof Uint8Array) {
      body = Buffer.from(payload);
      if (!headers['content-type']) headers['content-type'] = 'application/octet-stream';
    } else if (typeof payload === 'string') {
      body = Buffer.from(payload, 'utf8');
      if (!headers['content-type']) headers['content-type'] = 'text/plain; charset=utf-8';
    } else {
      body = Buffer.from(JSON.stringify(payload) ?? '', 'utf8');
      if (!headers['content-type']) headers['content-type'] = 'application/json; charset=utf-8';
    }
    if (!headers['content-length']) headers['content-length'] = String(body.length);
    return { statusCode: reply.statusCode, headers, body };
  }

  private async executar(entrada: EntradaRequisicao): Promise<RespostaInterna> {
    const { path, query } = analisarUrl(entrada.url);
    const request: HttpRequest = {
      method: entrada.method,
      url: entrada.url,
      path,
      headers: entrada.headers,
      body: undefined,
      params: {},
      query,
      ip: entrada.ip,
      traceId: '',
    };
    let reply = new HttpReply();
    try {
      for (const hook of this.hooks.onRequest) {
        await hook(request, reply);
        if (reply.sent) break;
      }
      if (!reply.sent) {
        const encontrada = this.encontrarRota(request.method, path);
        if (!encontrada) {
          if (this.notFoundHandler) {
            const retorno = await this.notFoundHandler(request, reply);
            if (retorno instanceof HttpReply) reply = retorno;
            else if (retorno !== undefined && !reply.sent) {
              reply.body = retorno;
              reply.sent = true;
            }
          }
          if (!reply.sent) {
            reply.code(404).send(
              corpoErroPadrao(request, 'NOT_FOUND', 'Recurso não encontrado.'),
            );
          }
        } else {
          const { rota, params } = encontrada;
          request.params = params;
          for (const hook of rota.onRequest) {
            await hook(request, reply);
            if (reply.sent) break;
          }
          if (!reply.sent) {
            if (entrada.erroLeitura) throw entrada.erroLeitura;
            request.body = parsearCorpo(entrada.rawBody, entrada.headers, this.bodyLimit);
            for (const hook of this.hooks.preHandler) {
              await hook(request, reply);
              if (reply.sent) break;
            }
          }
          if (!reply.sent) {
            for (const hook of rota.preHandler) {
              await hook(request, reply);
              if (reply.sent) break;
            }
          }
          if (!reply.sent) {
            const retorno = await rota.handler(request, reply);
            if (retorno instanceof HttpReply) reply = retorno;
            else if (!reply.sent && retorno !== undefined) {
              reply.body = retorno;
              reply.sent = true;
            } else if (!reply.sent) {
              reply.sent = true;
            }
          }
        }
      }
    } catch (error) {
      try {
        if (this.errorHandler) {
          const retorno = await this.errorHandler(error, request, reply);
          if (retorno instanceof HttpReply) reply = retorno;
          else if (retorno !== undefined && !reply.sent) {
            reply.body = retorno;
            reply.sent = true;
          } else if (!reply.sent) {
            reply.sent = true;
          }
        } else if (!reply.sent) {
          const statusCode = (error as { statusCode?: unknown }).statusCode;
          const ehCliente = typeof statusCode === 'number'
            && statusCode >= 400
            && statusCode < 500;
          if (ehCliente) {
            reply.code(400).send(
              corpoErroPadrao(request, 'INVALID_REQUEST', 'Requisição inválida.'),
            );
          } else {
            reply.code(500).send(
              corpoErroPadrao(request, 'INTERNAL_ERROR', 'Erro interno.'),
            );
          }
        }
      } catch {
        // Falha no próprio tratador de erros: resposta genérica, sem vazar detalhes.
        reply = new HttpReply();
        reply.code(500).send(corpoErroPadrao(request, 'INTERNAL_ERROR', 'Erro interno.'));
      }
    }
    return this.finalizar(reply);
  }

  private async lerCorpo(req: IncomingMessage): Promise<{ rawBody: Buffer; erro?: HttpError }> {
    const partes: Buffer[] = [];
    let total = 0;
    let excedeu = false;
    for await (const bloco of req) {
      const bytes = Buffer.isBuffer(bloco) ? bloco : Buffer.from(bloco as Uint8Array);
      total += bytes.length;
      if (total > this.bodyLimit) {
        excedeu = true;
        continue;
      }
      partes.push(bytes);
    }
    if (excedeu) {
      return { rawBody: Buffer.alloc(0), erro: new HttpError(413, 'PAYLOAD_TOO_LARGE') };
    }
    return { rawBody: Buffer.concat(partes, total) };
  }

  private async atenderNode(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      const { rawBody, erro } = await this.lerCorpo(req);
      const headers: IncomingHttpHeaders = { ...req.headers };
      const method = (req.method ?? 'GET').toUpperCase();
      const ip = req.socket.remoteAddress ?? '127.0.0.1';
      const resposta = await this.executar({
        method,
        url: req.url ?? '/',
        headers,
        rawBody,
        ip,
        erroLeitura: erro,
      });
      res.writeHead(resposta.statusCode, resposta.headers);
      res.end(resposta.body);
    } catch {
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      }
      res.end(JSON.stringify({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Erro interno.',
          retryable: false,
          details: null,
        },
        trace_id: '',
      }));
    }
  }

  async listen(options: ListenOptions): Promise<{ host: string; port: number }> {
    if (this.server) throw new Error('Servidor HTTP já está em execução.');
    const server = createServer((req, res) => {
      void this.atenderNode(req, res);
    });
    this.server = server;
    await new Promise<void>((resolve, reject) => {
      const aoFalhar = (erro: Error) => {
        this.server = undefined;
        reject(erro);
      };
      server.once('error', aoFalhar);
      server.listen(options.port, options.host ?? '0.0.0.0', () => {
        server.off('error', aoFalhar);
        resolve();
      });
    });
    const endereco = server.address();
    if (endereco && typeof endereco === 'object') {
      return { host: endereco.address, port: endereco.port };
    }
    return { host: options.host ?? '0.0.0.0', port: options.port };
  }

  async close(): Promise<void> {
    const server = this.server;
    this.server = undefined;
    if (!server) return;
    await new Promise<void>((resolve) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }

  async inject(options: InjectOptions): Promise<InjectResponse> {
    const method = options.method.toUpperCase();
    const headers: IncomingHttpHeaders = {};
    for (const [chave, valor] of Object.entries(options.headers ?? {})) {
      headers[chave.toLowerCase()] = valor;
    }
    let rawBody: Buffer = Buffer.alloc(0);
    if (
      options.payload !== undefined
      && options.payload !== null
      && method !== 'GET'
      && method !== 'HEAD'
    ) {
      if (Buffer.isBuffer(options.payload)) {
        rawBody = options.payload;
      } else if (typeof options.payload === 'string') {
        rawBody = Buffer.from(options.payload, 'utf8');
      } else {
        rawBody = Buffer.from(JSON.stringify(options.payload), 'utf8');
        if (!headers['content-type']) headers['content-type'] = 'application/json';
      }
      if (!headers['content-length']) headers['content-length'] = String(rawBody.length);
    }
    const resposta = await this.executar({
      method,
      url: options.url,
      headers,
      rawBody,
      ip: '127.0.0.1',
    });
    const body = resposta.body.toString('utf8');
    return {
      statusCode: resposta.statusCode,
      headers: resposta.headers,
      body,
      payload: body,
      rawPayload: resposta.body,
      json: <T = unknown>() => JSON.parse(body) as T,
    };
  }
}

export function criarHttpApp(options: HttpAppOptions = {}): HttpApp {
  return new HttpApp(options);
}

/** Cabeçalhos equivalentes ao perfil seguro anterior (CSP desligada). */
export function instalarCabecalhosSeguranca(app: HttpApp): void {
  app.addHook('onRequest', (_request, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'SAMEORIGIN');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('cross-origin-opener-policy', 'same-origin');
    reply.header('cross-origin-resource-policy', 'same-origin');
    reply.header('x-dns-prefetch-control', 'off');
    reply.header('x-permitted-cross-domain-policies', 'none');
    reply.header('x-download-options', 'noopen');
    reply.header('strict-transport-security', 'max-age=15552000; includeSubDomains');
  });
}

export function instalarCors(app: HttpApp, options: CorsOptions = {}): void {
  const metodos = options.methods ?? ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'];
  app.addHook('onRequest', (request, reply) => {
    const origem = request.headers.origin;
    if (options.origin === true) {
      reply.header(
        'access-control-allow-origin',
        typeof origem === 'string' && origem.length > 0 ? origem : '*',
      );
      reply.header('vary', 'Origin');
    } else if (typeof options.origin === 'string') {
      reply.header('access-control-allow-origin', options.origin);
    } else if (Array.isArray(options.origin) && typeof origem === 'string'
      && options.origin.includes(origem)) {
      reply.header('access-control-allow-origin', origem);
      reply.header('vary', 'Origin');
    }
    if (options.credentials) reply.header('access-control-allow-credentials', 'true');
    if (request.method === 'OPTIONS') {
      reply.header('access-control-allow-methods', metodos.join(', '));
      const pedido = request.headers['access-control-request-headers'];
      const permitidos = options.allowedHeaders?.join(', ')
        ?? (typeof pedido === 'string' ? pedido : '*');
      reply.header('access-control-allow-headers', permitidos);
      reply.code(204).send();
    }
  });
}

export function instalarLimiteTaxa(
  app: HttpApp,
  options: RateLimitOptions,
  aoExceder: () => unknown,
): void {
  const janelas = new Map<string, { contagem: number; reiniciaEm: number }>();
  app.addHook('onRequest', (request) => {
    const agora = Date.now();
    if (janelas.size > 10_000) {
      for (const [chave, janela] of janelas) {
        if (janela.reiniciaEm <= agora) janelas.delete(chave);
      }
    }
    const chave = request.ip;
    const atual = janelas.get(chave);
    if (!atual || atual.reiniciaEm <= agora) {
      janelas.set(chave, { contagem: 1, reiniciaEm: agora + options.janelaMs });
      return;
    }
    atual.contagem += 1;
    if (atual.contagem > options.max) throw aoExceder();
  });
}
