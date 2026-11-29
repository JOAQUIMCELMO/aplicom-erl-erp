/** Cliente HTTP comum. Nenhum fornecedor externo é acessado daqui. */

export type FetchImpl = typeof globalThis.fetch;

export interface ErroApiDetalhe {
  code: string;
  message: string;
  details?: unknown;
}

/** Envelope devolvido pelo backend: `{ error: { code, message, details } }`. */
export interface CorpoErro {
  error?: Partial<ErroApiDetalhe> & { trace_id?: string };
  trace_id?: string;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;
  readonly traceId: string;

  constructor(info: ErroApiDetalhe, status: number, traceId = '') {
    super(info.message);
    this.name = 'ApiError';
    this.code = info.code;
    this.status = status;
    this.details = info.details;
    this.traceId = traceId;
  }

  /** Capacidade bloqueada pelo backend, quando informada em `details`. */
  get capability(): string | null {
    if (!this.details || typeof this.details !== 'object') return null;
    const valor = (this.details as { capability?: unknown }).capability;
    return typeof valor === 'string' ? valor : null;
  }
}

export interface Requisicao {
  baseUrl: string;
  path: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string;
  traceId?: string;
  fetchImpl?: FetchImpl;
}

function novoTraceId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'trace-local';
}

function erroDaResposta(
  status: number,
  corpo: unknown,
  traceId: string,
  resposta?: Response,
): ApiError {
  const objeto = corpo as CorpoErro | null;
  const erro = objeto?.error;
  const code = typeof erro?.code === 'string' ? erro.code : 'INTERNAL_ERROR';
  const message = typeof erro?.message === 'string'
    ? erro.message
    : 'Não foi possível concluir a solicitação.';
  const rastro = typeof erro?.trace_id === 'string'
    ? erro.trace_id
    : typeof objeto?.trace_id === 'string'
      ? objeto.trace_id
      : (resposta?.headers.get('x-trace-id') ?? traceId);
  return new ApiError({
    code,
    message,
    details: erro?.details,
  }, status, rastro);
}

export async function requisitar<T>(req: Requisicao): Promise<T> {
  const traceId = req.traceId ?? novoTraceId();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-trace-id': traceId,
  };
  if (req.body !== undefined) headers['Content-Type'] = 'application/json';
  if (req.token) headers.Authorization = `Bearer ${req.token}`;

  const buscar = req.fetchImpl ?? globalThis.fetch;
  const resposta = await buscar(`${req.baseUrl}${req.path}`, {
    method: req.method ?? 'GET',
    headers,
    body: req.body === undefined ? undefined : JSON.stringify(req.body),
  });

  const texto = await resposta.text();
  let corpo: unknown;
  if (texto) {
    try {
      corpo = JSON.parse(texto) as unknown;
    } catch {
      if (!resposta.ok) {
        throw erroDaResposta(resposta.status, null, traceId, resposta);
      }
      throw new ApiError({
        code: 'INTERNAL_ERROR',
        message: 'Resposta inesperada do servidor.',
      }, resposta.status, traceId);
    }
  }

  if (!resposta.ok) {
    throw erroDaResposta(resposta.status, corpo, traceId, resposta);
  }
  return corpo as T;
}
