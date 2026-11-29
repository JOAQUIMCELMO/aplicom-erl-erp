import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import { criarClienteEntregas } from '../../src/api/entregas.js';

function resposta(corpo: unknown = {}): Response {
  return new Response(JSON.stringify(corpo), {
    status: 200, headers: { 'content-type': 'application/json' },
  });
}

function clienteComFetch(corpo: unknown = {}) {
  const fetchImpl = vi.fn(async () => resposta(corpo));
  const cliente = criarClienteEntregas(
    'http://entregas', 'token-da-pessoa', fetchImpl,
  );
  return { cliente, fetchImpl };
}

function ultimaChamada(fetchImpl: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchImpl.mock.calls.at(-1) as unknown as [string, RequestInit];
  return {
    url,
    method: init.method ?? 'GET',
    body: init.body ? JSON.parse(String(init.body)) as unknown : undefined,
    headers: init.headers as Record<string, string>,
  };
}

describe('cliente tipado da APLICOM ENTREGAS', () => {
  it('usa o prefixo público e o token da pessoa na cobertura local', async () => {
    const { cliente, fetchImpl } = clienteComFetch([]);
    await cliente.listarZonas();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/zones',
    );
    expect(ultimaChamada(fetchImpl).headers.Authorization)
      .toBe('Bearer token-da-pessoa');

    await cliente.criarZona({
      code: 'ZONA-1', name: 'Centro', cepPrefix: '013',
    });
    expect(ultimaChamada(fetchImpl).body).toEqual({
      code: 'ZONA-1', name: 'Centro', cepPrefix: '013',
    });

    await cliente.listarOpcoes();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/delivery-options',
    );
    await cliente.criarOpcao({
      code: 'LOCAL', description: 'Entrega local', amountCents: 1500,
    });
    expect(ultimaChamada(fetchImpl).body).toEqual({
      code: 'LOCAL', description: 'Entrega local', amountCents: 1500,
    });
  });

  it('cobre veículos e entregadores sem credencial de frota', async () => {
    const { cliente, fetchImpl } = clienteComFetch([]);
    await cliente.criarVeiculo({
      code: 'VEI-1', plate: 'ABC1C34', model: 'Van', capacityKg: 500,
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/vehicles',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      code: 'VEI-1', plate: 'ABC1C34', model: 'Van', capacityKg: 500,
    });
    await cliente.listarVeiculos();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/vehicles',
    );

    await cliente.criarEntregador({ code: 'ENT-1', name: 'Maria' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/drivers',
    );
    await cliente.listarEntregadores();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/drivers',
    );
    for (const chamada of fetchImpl.mock.calls) {
      expect(JSON.stringify(chamada)).not.toMatch(/fleetToken|apiKey|clientSecret/i);
    }
  });

  it('cobre criação, leitura, atribuição e conclusão de entregas', async () => {
    const { cliente, fetchImpl } = clienteComFetch({
      id: 'entrega-1', deliveryNumber: 'ENT-1',
    });
    await cliente.criarEntrega({
      idempotencyKey: 'ent-1234', zoneId: 'zona-1',
      deliveryOptionId: 'opcao-1', recipientName: 'Ana',
      address: 'Rua A, 1', cep: '01310-100',
      scheduledFrom: '2026-01-01T10:00:00.000Z',
      scheduledTo: '2026-01-01T12:00:00.000Z',
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/deliveries',
    );
    expect(ultimaChamada(fetchImpl).body).toMatchObject({
      idempotencyKey: 'ent-1234',
    });
    expect(ultimaChamada(fetchImpl).body).not.toHaveProperty('reference');

    await cliente.buscarEntrega('entrega-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/deliveries/entrega-1',
    );
    await cliente.atribuirEntrega('entrega-1', {
      routeId: 'rota-1', position: 2,
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/deliveries/entrega-1/assign',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      routeId: 'rota-1', position: 2,
    });
    await cliente.concluirEntrega('entrega-1', {
      recipientName: 'Ana', reference: 'REC-1', actor: 'entregador',
    });
    expect(ultimaChamada(fetchImpl).body).toEqual({
      recipientName: 'Ana', reference: 'REC-1', actor: 'entregador',
    });
  });

  it('cobre cancelamento e falha com responsável e motivo', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ id: 'entrega-1' });
    await cliente.cancelarEntrega('entrega-1', 'gestor');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/deliveries/entrega-1/cancel',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({ actor: 'gestor' });

    await cliente.falharEntrega('entrega-1', 'gestor', 'Endereço incorreto');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/deliveries/entrega-1/fail',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      actor: 'gestor', reason: 'Endereço incorreto',
    });
  });

  it('cobre rotas, saída idempotente e cancelamento que libera paradas', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ id: 'rota-1' });
    await cliente.criarRota({
      code: 'ROTA-1', vehicleId: 'veiculo-1', driverId: 'entregador-1',
      startsAt: '2026-01-01T10:00:00.000Z', endsAt: '2026-01-01T14:00:00.000Z',
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/routes',
    );
    await cliente.listarRotas();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/routes',
    );
    await cliente.buscarRota('rota-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/routes/rota-1',
    );
    await cliente.iniciarRota('rota-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/routes/rota-1/start',
    );
    await cliente.cancelarRota('rota-1', 'gestor');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/routes/rota-1/cancel',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({ actor: 'gestor' });
  });

  it('cobre saúde e relatório por período e agrupamento', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ status: 'ok' });
    expect(await cliente.saude()).toEqual({ status: 'ok' });
    expect(ultimaChamada(fetchImpl).url).toBe('http://entregas/health');

    await cliente.relatorioEntregas(
      '2026-01-01', '2026-02-01', 'zone',
    );
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/reports/deliveries'
      + '?from=2026-01-01&to=2026-02-01&groupBy=zone',
    );
  });

  it('lê e salva a preferência visual do COLOR STUDIO com GET e PUT', async () => {
    const { cliente, fetchImpl } = clienteComFetch({
      ambiente: 'APC-COLOR-023', modo: 'escuro', origem: 'usuario',
      escopoEscrita: 'usuario',
    });
    expect(await cliente.visualPreferences()).toMatchObject({
      ambiente: 'APC-COLOR-023',
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://entregas/api/v1/entregas/visual-preferences',
    );
    expect(ultimaChamada(fetchImpl).method).toBe('GET');

    await cliente.salvarVisualPreferences({ ambiente: null, modo: 'claro' });
    const chamada = ultimaChamada(fetchImpl);
    expect(chamada.url).toBe(
      'http://entregas/api/v1/entregas/visual-preferences',
    );
    expect(chamada.method).toBe('PUT');
    expect(chamada.body).toEqual({ ambiente: null, modo: 'claro' });
  });

  it('mantém bloqueios fail-closed com a capacidade informada pelo backend', async () => {
    const fetchErro = vi.fn(async () => new Response(JSON.stringify({
      error: {
        code: 'CAPABILITY_NOT_PUBLISHED',
        message: 'detalhe interno',
        details: { capability: 'tracking.query' },
      },
      trace_id: 'rastro',
    }), { status: 403, headers: { 'content-type': 'application/json' } }));
    const bloqueado = criarClienteEntregas('http://entregas', 'token', fetchErro);
    const capturado = await bloqueado.consultarRastreio({}).catch((erro: unknown) => erro);
    expect(capturado).toBeInstanceOf(ApiError);
    expect(capturado).toMatchObject({
      status: 403,
      code: 'CAPABILITY_NOT_PUBLISHED',
    });
    expect((capturado as ApiError).capability).toBe('tracking.query');

    await bloqueado.cotarFrete({}).catch(() => undefined);
    expect(ultimaChamada(fetchErro).url).toBe(
      'http://entregas/api/v1/entregas/shipping/quotes',
    );
    await bloqueado.consultarRastreio({}).catch(() => undefined);
    expect(ultimaChamada(fetchErro).url).toBe(
      'http://entregas/api/v1/entregas/tracking/queries',
    );
  });
});
