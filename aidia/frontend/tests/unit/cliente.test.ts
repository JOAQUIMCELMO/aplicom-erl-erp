import { describe, expect, it, vi } from 'vitest';
import { criarClienteAidia } from '../../src/api/cliente.js';

describe('AIDIA frontend — cliente HTTP', () => {
  it('envia token do Core e consome somente /api/v1/aidia', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => new Response(
      JSON.stringify([{ id: 'p1', code: 'BASICO' }]),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));

    const cliente = criarClienteAidia('http://127.0.0.1:3011', 'token-teste', fetchImpl);
    const planos = await cliente.listarPlanos();

    expect(planos).toHaveLength(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('http://127.0.0.1:3011/api/v1/aidia/planos');
    expect((init as RequestInit).headers).toMatchObject({ authorization: 'Bearer token-teste' });
    expect(url).not.toMatch(/openai|anthropic|freellm/i);
  });

  it('normaliza falha sem expor corpo bruto', async () => {
    const fetchImpl = vi.fn(async () => new Response(
      JSON.stringify({ error: { code: 'QUOTA_EXCEEDED', message: 'Cota excedida.' } }),
      { status: 429, headers: { 'content-type': 'application/json' } },
    ));
    const cliente = criarClienteAidia('http://127.0.0.1:3011', 'token-teste', fetchImpl);
    await expect(cliente.listarPlanos()).rejects.toThrow('Cota excedida.');
  });
});
