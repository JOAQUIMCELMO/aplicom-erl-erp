import { afterEach, describe, expect, it, vi } from 'vitest';
import { criarPublicador } from '../../src/modules/execution/outbox.publisher.js';

const evento = {
  id: '018f3c2a-7b4e-7c11-9a03-000000000099',
  tenantId: '018f3c2a-7b4e-7c11-9a03-4f2d8e1b6c90',
  aggregateType: 'execution',
  aggregateId: '018f3c2a-7b4e-7c11-9a03-000000000001',
  eventType: 'execution.completed',
  payload: { trace_id: 'trace-1' },
  attempts: 0,
};

describe('Publicador do outbox', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sem URL, nenhum publicador é criado', () => {
    expect(criarPublicador({ secret: 'segredo' })).toBeNull();
  });

  it('com URL, o segredo é obrigatório', () => {
    expect(() => criarPublicador({ url: 'http://localhost/events' })).toThrow();
  });

  it('envia assinatura HMAC e usa o id do evento como idempotência', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: { headers: Record<string, string> }) => ({
        ok: true,
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const publicador = criarPublicador({
      url: 'http://localhost/events',
      secret: 'segredo',
    });
    await publicador!.publicar(evento);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0]![1];
    expect(init.headers['x-aplicom-event-id']).toBe(evento.id);
    expect(init.headers['x-idempotency-key']).toBe(evento.id);
    expect(init.headers['x-aplicom-signature']).toMatch(/^sha256=[a-f0-9]{64}$/);
  });

  it('recusa HTTP não-sucedido', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: { headers: Record<string, string> }) => ({
        ok: false,
        status: 500,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const publicador = criarPublicador({
      url: 'http://localhost/events',
      secret: 'segredo',
    });

    await expect(publicador!.publicar(evento)).rejects.toThrow();
  });
});
