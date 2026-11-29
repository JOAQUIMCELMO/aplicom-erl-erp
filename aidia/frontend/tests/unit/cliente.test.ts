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

  it('A4/A5 consome evals e limites sem enviar tenant no corpo', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => new Response(
      JSON.stringify({ ok: true }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));
    const cliente = criarClienteAidia('http://127.0.0.1:3011', 'token-teste', fetchImpl);

    await cliente.evals('2026-01-01T00:00:00.000Z', '2026-01-31T00:00:00.000Z');
    const [urlEvals] = fetchImpl.mock.calls[0]!;
    expect(urlEvals).toContain('/api/v1/aidia/evals?de=');
    expect(urlEvals).toContain('ate=');

    await cliente.definirLimite({
      monthlyBudgetCents: 10_000, alertPct: 80, onLimitAction: 'block',
    });
    const [urlLimite, initLimite] = fetchImpl.mock.calls[1]!;
    expect(urlLimite).toBe('http://127.0.0.1:3011/api/v1/aidia/limites');
    expect((initLimite as RequestInit).method).toBe('PUT');
    expect(JSON.stringify((initLimite as RequestInit).body)).not.toContain('tenant_id');
  });
});
