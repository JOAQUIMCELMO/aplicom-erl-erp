import { describe, expect, it } from 'vitest';
import { ApiError, requisitar } from '../../src/api/http.js';

function resposta(status: number, corpo: unknown, traceId = 'rastro-1'): Response {
  return new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), {
    status,
    headers: {
      'content-type': 'application/json',
      'x-trace-id': traceId,
    },
  });
}

describe('cliente HTTP do navegador', () => {
  it('envia cabeçalho de rastro, token e corpo sem efeito externo', async () => {
    let captura: RequestInit | undefined;
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      captura = init;
      return resposta(200, { ok: true });
    }) as typeof fetch;

    const resultado = await requisitar<{ ok: boolean }>({
      baseUrl: 'http://localhost', path: '/api/v1/erly/modelos',
      method: 'POST', body: { pergunta: 'Olá' }, token: 'token-da-pessoa',
      traceId: 'rastro-fixado', fetchImpl,
    });

    expect(resultado).toEqual({ ok: true });
    const cabecalhos = captura?.headers as Record<string, string>;
    expect(cabecalhos['x-trace-id']).toBe('rastro-fixado');
    expect(cabecalhos.Authorization).toBe('Bearer token-da-pessoa');
    expect(cabecalhos['Content-Type']).toBe('application/json');
    expect(captura?.body).toBe(JSON.stringify({ pergunta: 'Olá' }));
  });

  it('normaliza erro fail-closed sem detalhe técnico', async () => {
    const fetchImpl = (async () => resposta(403, {
      error: {
        code: 'CAPABILITY_NOT_PUBLISHED',
        message: 'Esta capacidade ainda não foi publicada.',
        details: null,
      },
      trace_id: 'rastro-do-core',
    })) as typeof fetch;

    const erro = await requisitar({
      baseUrl: 'http://localhost', path: '/capacidades/ai.completion/executar',
      method: 'POST', body: {}, fetchImpl,
    }).then(() => null).catch((valor: unknown) => valor);

    expect(erro).toBeInstanceOf(ApiError);
    const apiErro = erro as ApiError;
    expect(apiErro.status).toBe(403);
    expect(apiErro.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(apiErro.capability).toBeNull();
    expect(apiErro.message).not.toContain('ai.completion');
    expect(apiErro.traceId).toBe('rastro-do-core');
  });

  it('não transforma resposta inválida em sucesso', async () => {
    const fetchImpl = (async () => resposta(200, 'não-json')) as typeof fetch;
    const erro = await requisitar({
      baseUrl: 'http://localhost', path: '/x', fetchImpl,
    }).then(() => null).catch((valor: unknown) => valor);
    expect((erro as ApiError).code).toBe('INTERNAL_ERROR');
  });
});
