/** Cliente HTTP comum. Nenhum fornecedor externo é acessado daqui. */

export type FetchImpl = typeof globalThis.fetch;

export interface ErroApiDetalhe {
  code: string;
  message: string;
  retryable: boolean;
  details?: unknown;
  trace_id: string;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;
  readonly traceId: string;
  readonly details: unknown;

  constructor(info: ErroApiDetalhe, status: number) {
    super(info.message);
    this.name = 'ApiError';
    this.code = info.code;
    this.status = status;
    this.retryable = info.retryable;
    this.traceId = info.trace_id;
    this.details = info.details;
  }
}

export interface Requisicao {
  baseUrl: string;
  path: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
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

function erroDaResposta(status: number, corpo: unknown, traceId: string): ApiError {
  const objeto = corpo as { error?: Partial<ErroApiDetalhe>; trace_id?: string } | null;
  const erro = objeto?.error;
  const code = typeof erro?.code === 'string' ? erro.code : 'INTERNAL_ERROR';
  const message = typeof erro?.message === 'string'
    ? erro.message
    : 'Não foi possível concluir a solicitação.';
  return new ApiError({
    code,
    message,
    retryable: erro?.retryable === true,
    details: erro?.details,
    trace_id: typeof objeto?.trace_id === 'string' ? objeto.trace_id : traceId,
  }, status);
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
      if (!resposta.ok) throw erroDaResposta(resposta.status, null, traceId);
      throw new ApiError({
        code: 'INTERNAL_ERROR',
        message: 'Resposta inesperada do servidor.',
        retryable: false,
        trace_id: traceId,
      }, resposta.status);
    }
  }

  if (!resposta.ok) throw erroDaResposta(resposta.status, corpo, traceId);
  return corpo as T;
}

/** Baixa `.eml` e anexos sem transformar o conteúdo binário em JSON. */
export async function requisitarBinario(req: Requisicao): Promise<Blob> {
  const traceId = req.traceId ?? novoTraceId();
  const headers: Record<string, string> = {
    Accept: '*/*',
    'x-trace-id': traceId,
  };
  if (req.token) headers.Authorization = `Bearer ${req.token}`;

  const buscar = req.fetchImpl ?? globalThis.fetch;
  const resposta = await buscar(`${req.baseUrl}${req.path}`, {
    method: req.method ?? 'GET',
    headers,
  });

  if (!resposta.ok) {
    const texto = await resposta.text();
    let corpo: unknown;
    if (texto) {
      try {
        corpo = JSON.parse(texto) as unknown;
      } catch {
        corpo = null;
      }
    }
    throw erroDaResposta(resposta.status, corpo, traceId);
  }
  return resposta.blob();
}
