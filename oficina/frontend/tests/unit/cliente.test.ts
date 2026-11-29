import { describe, expect, it, vi } from 'vitest';
import { criarClienteOficina } from '../../src/api/oficina.js';

function resposta(corpo: unknown = {}): Response {
  return new Response(JSON.stringify(corpo), {
    status: 200, headers: { 'content-type': 'application/json' },
  });
}

function clienteComFetch(corpo: unknown = {}) {
  const fetchImpl = vi.fn(async () => resposta(corpo));
  const cliente = criarClienteOficina('http://oficina', 'token-da-pessoa', fetchImpl);
  return { cliente, fetchImpl };
}

function ultimaChamada(fetchImpl: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchImpl.mock.calls.at(-1) as unknown as [string, RequestInit];
  return { url, init, body: init.body ? JSON.parse(String(init.body)) as unknown : undefined };
}

describe('cliente tipado do APLICOM OFICINA', () => {
  it('usa o prefixo público e o token da pessoa em veículos e placas', async () => {
    const { cliente, fetchImpl } = clienteComFetch([]);
    await cliente.listarVeiculos('ABC1234');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://oficina/api/v1/oficina/vehicles?plate=ABC1234',
    );

    await cliente.listarPlacas('v-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://oficina/api/v1/oficina/vehicles/v-1/plates',
    );

    await cliente.converterPlaca('v-1', { actor: 'oficial' });
    const conversao = ultimaChamada(fetchImpl);
    expect(conversao.url).toBe(
      'http://oficina/api/v1/oficina/vehicles/v-1/convert-plate',
    );
    expect(conversao.body).toEqual({ actor: 'oficial' });

    await cliente.consultarDadosPlaca('v-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://oficina/api/v1/oficina/vehicles/v-1/data-query',
    );
  });

  it('gera orçamento e aprova pelo identificador do orçamento', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ id: 'b-1' });
    await cliente.gerarOrcamento('o-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://oficina/api/v1/oficina/service-orders/o-1/budget',
    );

    await cliente.aprovarOrcamento('b-1', {
      actor: 'gestor', approvalRecord: 'APROVADO-1',
    });
    const aprovacao = ultimaChamada(fetchImpl);
    expect(aprovacao.url).toBe(
      'http://oficina/api/v1/oficina/budgets/b-1/approve',
    );
    expect(aprovacao.body).toEqual({
      actor: 'gestor', approvalRecord: 'APROVADO-1',
    });
  });

  it('cria agendamento pela ordem, sem corpo inválido em start/complete/close', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ id: 'a-1' });
    await cliente.criarAgendamento('o-1', {
      bayId: 'b-1', team: 'equipe', startsAt: '2026-01-01T10:00:00Z',
      endsAt: '2026-01-01T11:00:00Z',
    });
    const agendamento = ultimaChamada(fetchImpl);
    expect(agendamento.url).toBe(
      'http://oficina/api/v1/oficina/service-orders/o-1/appointments',
    );
    expect(agendamento.body).toEqual({
      bayId: 'b-1', team: 'equipe', startsAt: '2026-01-01T10:00:00Z',
      endsAt: '2026-01-01T11:00:00Z',
    });

    for (const [metodo, sufixo] of [
      [cliente.iniciarOrdem, 'start'],
      [cliente.concluirOrdem, 'complete'],
      [cliente.fecharOrdem, 'close'],
    ] as const) {
      await metodo('o-1');
      const chamada = ultimaChamada(fetchImpl);
      expect(chamada.url).toBe(
        `http://oficina/api/v1/oficina/service-orders/o-1/${sufixo}`,
      );
      expect(chamada.body).toEqual({});
    }
  });

  it('mantém bloqueios fail-closed e leitura composta da ordem', async () => {
    const { cliente, fetchImpl } = clienteComFetch({
      id: 'o-1', items: [{ id: 'i-1' }], inspections: [{ id: 'n-1' }],
      appointments: [{ id: 'a-1' }],
    });
    expect(await cliente.listarItens('o-1')).toEqual([{ id: 'i-1' }]);
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://oficina/api/v1/oficina/service-orders/o-1',
    );
    expect(await cliente.listarInspecoes('o-1')).toEqual([{ id: 'n-1' }]);
    expect(await cliente.listarAgendamentos('o-1')).toEqual([{ id: 'a-1' }]);

    await cliente.emitirDocumentoFiscal('o-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://oficina/api/v1/oficina/service-orders/o-1/invoice',
    );

    const fetchErro = vi.fn(async () => new Response(JSON.stringify({
      error: {
        code: 'CAPABILITY_NOT_PUBLISHED', message: 'interno', retryable: false,
      },
      trace_id: 'rastro',
    }), { status: 403, headers: { 'content-type': 'application/json' } }));
    const bloqueado = criarClienteOficina('http://oficina', 'token', fetchErro);
    await expect(bloqueado.consultarDadosPlaca('v-1')).rejects.toMatchObject({
      status: 403, code: 'CAPABILITY_NOT_PUBLISHED',
    });
  });
});
