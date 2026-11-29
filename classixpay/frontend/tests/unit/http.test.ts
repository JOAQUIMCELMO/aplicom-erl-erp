import { describe, expect, it, vi } from 'vitest';
import { ApiError, requisitar } from '../../src/api/http.js';

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('cliente HTTP', () => {
  it('envia token, rastro e corpo sem expor segredo algum', async () => {
    const fetchImpl = vi.fn(async () => json({ ok: true }));
    const resultado = await requisitar<{ ok: boolean }>({
      baseUrl: 'http://api',
      path: '/api/v1/classixpay/charges',
      method: 'POST',
      body: { orderReference: 'pedido-1', amountCents: 1000 },
      token: 'token-da-sessao',
      traceId: 'rastro-1',
      fetchImpl,
    });
    expect(resultado.ok).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://api/api/v1/classixpay/charges');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer token-da-sessao');
    expect(headers['x-trace-id']).toBe('rastro-1');
    expect(headers['Content-Type']).toBe('application/json');
    expect(init.body).toBe('{"orderReference":"pedido-1","amountCents":1000}');
  });

  it('não envia cabeçalho de autorização sem token', async () => {
    const fetchImpl = vi.fn(async () => json({}));
    await requisitar({ baseUrl: 'http://api', path: '/health', fetchImpl });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('transforma envelope de erro em ApiError com código e rastro', async () => {
    const fetchImpl = vi.fn(async () => json({
      success: false,
      error: {
        code: 'CAPABILITY_NOT_PUBLISHED',
        message: 'Capacidade não publicada.',
        retryable: false,
      },
      trace_id: 'rastro-erro',
    }, 403));
    const erro = await requisitar({
      baseUrl: 'http://api', path: '/x', fetchImpl,
    }).catch((capturado: unknown) => capturado);
    expect(erro).toBeInstanceOf(ApiError);
    const apiErro = erro as ApiError;
    expect(apiErro.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(apiErro.status).toBe(403);
    expect(apiErro.traceId).toBe('rastro-erro');
    expect(apiErro.message).toBe('Capacidade não publicada.');
  });

  it('aceita resposta vazia de logout', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));
    const resultado = await requisitar<void>({
      baseUrl: 'http://core', path: '/api/v1/auth/logout', method: 'POST', fetchImpl,
    });
    expect(resultado).toBeUndefined();
  });
});
