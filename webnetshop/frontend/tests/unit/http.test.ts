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
      path: '/api/v1/webnetshop/products',
      method: 'POST',
      body: { code: 'PROD-1', name: 'Produto' },
      token: 'token-da-sessao',
      traceId: 'rastro-1',
      fetchImpl,
    });
    expect(resultado.ok).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://api/api/v1/webnetshop/products');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer token-da-sessao');
    expect(headers['x-trace-id']).toBe('rastro-1');
    expect(headers['Content-Type']).toBe('application/json');
    expect(init.body).toBe('{"code":"PROD-1","name":"Produto"}');
  });

  it('não envia cabeçalho de autorização sem token', async () => {
    const fetchImpl = vi.fn(async () => json({}));
    await requisitar({ baseUrl: 'http://api', path: '/health', fetchImpl });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('transforma envelope de erro em ApiError com código, detalhes e rastro', async () => {
    const fetchImpl = vi.fn(async () => json({
      error: {
        code: 'CAPABILITY_NOT_PUBLISHED',
        message: 'Capacidade não publicada.',
        details: { capability: 'payment.charge' },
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
    expect(apiErro.capability).toBe('payment.charge');
    expect(apiErro.message).toBe('Capacidade não publicada.');
  });

  it('aceita resposta vazia e não transforma HTML em dado', async () => {
    const vazio = vi.fn(async () => new Response(null, { status: 204 }));
    expect(await requisitar<void>({
      baseUrl: 'http://core', path: '/api/v1/auth/logout', method: 'POST', fetchImpl: vazio,
    })).toBeUndefined();

    const html = vi.fn(async () => new Response('<html>erro</html>', {
      status: 200, headers: { 'content-type': 'text/html' },
    }));
    const erro = await requisitar({
      baseUrl: 'http://api', path: '/x', fetchImpl: html,
    }).catch((capturado: unknown) => capturado);
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).code).toBe('INTERNAL_ERROR');
  });

  it('usa rastro do cabeçalho quando o corpo não informa um', async () => {
    const resposta = new Response(JSON.stringify({
      error: { code: 'OUT_OF_STOCK', message: 'Sem estoque.' },
    }), {
      status: 409,
      headers: {
        'content-type': 'application/json',
        'x-trace-id': 'rastro-do-header',
      },
    });
    const fetchImpl = vi.fn(async () => resposta);
    const erro = await requisitar({
      baseUrl: 'http://api', path: '/x', fetchImpl,
    }).catch((capturado: unknown) => capturado) as ApiError;
    expect(erro.code).toBe('OUT_OF_STOCK');
    expect(erro.traceId).toBe('rastro-do-header');
  });
});
