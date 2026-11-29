import { describe, expect, it, vi } from 'vitest';
import type { FetchImpl } from '../../src/api/http.js';
import { criarClienteRcafacil } from '../../src/api/rcafacil.js';

function ambiente() {
  const chamadas: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    return new Response('{}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  const cliente = criarClienteRcafacil(
    'http://rcafacil', 'token-da-sessao', fetchImpl as unknown as FetchImpl,
  );
  return { cliente, chamadas, fetchImpl };
}

describe('cliente da API do RCAFácil', () => {
  it('usa as rotas do backend e repassa o token em todas as chamadas', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.listarContatos();
    await cliente.criarContato({ name: 'Ana', email: 'ana@x.com', kind: 'person' });
    await cliente.listarOportunidades();
    await cliente.buscarOportunidade('op-1');
    await cliente.moverEtapa('op-1', {
      toStage: 'negotiation', actor: 'vendedor', reason: 'teste',
    });
    await cliente.historicoEtapas('op-1');
    await cliente.listarAtividades('op-1');
    await cliente.criarAtividade('op-1', { kind: 'call', description: 'Ligação' });
    await cliente.concluirAtividade('at-1');
    await cliente.criarProposta('op-1', 'Conteúdo da proposta');
    await cliente.listarPropostas('op-1');
    await cliente.submeterProposta('p-1');
    await cliente.aprovarProposta('p-1', 'gerente');
    await cliente.rejeitarProposta('p-1');
    await cliente.enviarProposta('p-1');
    await cliente.previsao();
    await cliente.criarMeta({
      ownerId: 'vendedor', periodStart: '2026-01-01',
      periodEnd: '2026-12-31', targetCents: 1000,
    });
    await cliente.listarMetas();
    await cliente.calcularComissoes(1000);
    await cliente.listarComissoes();

    expect(chamadas.map((c) => c.url)).toEqual([
      'http://rcafacil/api/v1/rcafacil/contacts',
      'http://rcafacil/api/v1/rcafacil/contacts',
      'http://rcafacil/api/v1/rcafacil/opportunities',
      'http://rcafacil/api/v1/rcafacil/opportunities/op-1',
      'http://rcafacil/api/v1/rcafacil/opportunities/op-1/move',
      'http://rcafacil/api/v1/rcafacil/opportunities/op-1/history',
      'http://rcafacil/api/v1/rcafacil/opportunities/op-1/activities',
      'http://rcafacil/api/v1/rcafacil/opportunities/op-1/activities',
      'http://rcafacil/api/v1/rcafacil/activities/at-1/complete',
      'http://rcafacil/api/v1/rcafacil/opportunities/op-1/proposals',
      'http://rcafacil/api/v1/rcafacil/opportunities/op-1/proposals',
      'http://rcafacil/api/v1/rcafacil/proposals/p-1/submit',
      'http://rcafacil/api/v1/rcafacil/proposals/p-1/approve',
      'http://rcafacil/api/v1/rcafacil/proposals/p-1/reject',
      'http://rcafacil/api/v1/rcafacil/proposals/p-1/send',
      'http://rcafacil/api/v1/rcafacil/forecast',
      'http://rcafacil/api/v1/rcafacil/goals',
      'http://rcafacil/api/v1/rcafacil/goals',
      'http://rcafacil/api/v1/rcafacil/commissions/calculate',
      'http://rcafacil/api/v1/rcafacil/commissions',
    ]);
    for (const chamada of chamadas) {
      expect((chamada.init.headers as Record<string, string>).Authorization)
        .toBe('Bearer token-da-sessao');
    }
  });

  it('codifica o filtro de etapa na consulta', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.listarOportunidades('closed_won');
    expect(chamadas[0].url).toBe(
      'http://rcafacil/api/v1/rcafacil/opportunities?stage=closed_won',
    );
  });

  it('envia a alíquota em basis points', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.calcularComissoes(1000);
    expect(JSON.parse(String(chamadas[0].init.body))).toEqual({ rateBps: 1000 });
  });
});
