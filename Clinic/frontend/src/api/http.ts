export interface ErroApi {
  status: number;
  code: string;
  message: string;
  traceId?: string;
  details?: Record<string, unknown> | null;
}

export type FetchImpl = typeof fetch;

async function lerJson(resposta: Response): Promise<unknown> {
  const texto = await resposta.text();
  if (!texto) return null;
  try { return JSON.parse(texto); } catch { return null; }
}

export async function requisitarJson<T>(
  fetchImpl: FetchImpl,
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const resposta = await fetchImpl(url, init);
  const corpo = await lerJson(resposta);
  if (!resposta.ok) {
    const erro = (corpo as { error?: { code?: string; message?: string; details?: Record<string, unknown> | null }; trace_id?: string } | null)?.error;
    const falha: ErroApi = {
      status: resposta.status,
      code: erro?.code ?? 'INTERNAL_ERROR',
      message: erro?.message ?? 'Falha na requisição.',
      traceId: (corpo as { trace_id?: string } | null)?.trace_id,
      details: erro?.details ?? null,
    };
    throw falha;
  }
  return corpo as T;
}
