import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import { criarClienteIavendai } from '../../src/api/iavendai.js';

function resposta(corpo: unknown = {}): Response {
  return new Response(JSON.stringify(corpo), {
    status: 200, headers: { 'content-type': 'application/json' },
  });
}

function clienteComFetch(corpo: unknown = {}) {
  const fetchImpl = vi.fn(async () => resposta(corpo));
  const cliente = criarClienteIavendai(
    'http://iavendai', 'token-da-pessoa', fetchImpl,
  );
  return { cliente, fetchImpl };
}

function ultimaChamada(fetchImpl: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchImpl.mock.calls.at(-1) as unknown as [string, RequestInit];
  return {
    url,
    init,
    method: init.method ?? 'GET',
    body: init.body ? JSON.parse(String(init.body)) as unknown : undefined,
  };
}

describe('cliente tipado do APLICOM IAVENDAI', () => {
  it('usa o prefixo público e o token da pessoa em organização e estrutura', async () => {
    const { cliente, fetchImpl } = clienteComFetch([]);
    await cliente.listarOrganizacoes();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/organizations',
    );

    await cliente.criarOrganizacao({ code: 'EMP', name: 'Empresa' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/organizations',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({ code: 'EMP', name: 'Empresa' });

    await cliente.criarCentroCusto({ code: 'CC', name: 'Centro', parentId: null });
    expect(ultimaChamada(fetchImpl).body).toEqual({
      code: 'CC', name: 'Centro', parentId: null,
    });
    await cliente.listarCentrosCusto();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/cost-centers',
    );

    await cliente.criarDepartamento({ code: 'DP', name: 'Departamento' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/departments',
    );
    await cliente.listarDepartamentos();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/departments',
    );
  });

  it('cobre contas, reclassificação e histórico', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ id: 'c-1' });
    await cliente.criarConta({
      code: '1.1.01', name: 'Caixa', type: 'asset', parentId: 'c-0',
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/accounts',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      code: '1.1.01', name: 'Caixa', type: 'asset', parentId: 'c-0',
    });

    await cliente.listarContas();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/accounts',
    );
    await cliente.buscarConta('c-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/accounts/c-1',
    );

    await cliente.reclassificarConta('c-1', {
      newCode: '1.1.02', actor: 'gestor', validFrom: '2026-01-01',
    });
    const reclassificacao = ultimaChamada(fetchImpl);
    expect(reclassificacao.url).toBe(
      'http://iavendai/api/v1/iavendai/accounts/c-1/reclassify',
    );
    expect(reclassificacao.body).toEqual({
      newCode: '1.1.02', actor: 'gestor', validFrom: '2026-01-01',
    });

    await cliente.listarReclassificacoes('c-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/accounts/c-1/reclassifications',
    );
  });

  it('cobre lançamentos, estorno e capacidade fiscal bloqueada', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ id: 'l-1' });
    await cliente.criarLancamento({
      description: 'Aluguel',
      lines: [{ accountId: 'a', debitCents: 1000, creditCents: 0 }],
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/journal-entries',
    );

    await cliente.listarLancamentos();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/journal-entries',
    );
    await cliente.buscarLancamento('l-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/journal-entries/l-1',
    );

    await cliente.estornarLancamento('l-1', { actor: 'gestor' });
    const estorno = ultimaChamada(fetchImpl);
    expect(estorno.url).toBe(
      'http://iavendai/api/v1/iavendai/journal-entries/l-1/reverse',
    );
    expect(estorno.body).toEqual({ actor: 'gestor' });

    await cliente.emitirDocumento({ journalEntryId: 'l-1' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/fiscal-documents',
    );
  });

  it('cobre inventário, saldos e movimentações', async () => {
    const { cliente, fetchImpl } = clienteComFetch([]);
    await cliente.criarItemEstoque({
      sku: 'SKU-1', description: 'Item', unitCostCents: 1000,
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/inventory-items',
    );
    await cliente.listarItensEstoque();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/inventory-items',
    );

    await cliente.criarLocalEstoque({ code: 'ALM', description: 'Almoxarifado' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/inventory-locations',
    );
    await cliente.listarLocaisEstoque();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/inventory-locations',
    );

    await cliente.criarMovimentacao({
      itemId: 'i-1', locationId: 'loc-1', kind: 'entry', quantity: 4,
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/inventory-movements',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      itemId: 'i-1', locationId: 'loc-1', kind: 'entry', quantity: 4,
    });
    await cliente.listarMovimentacoes();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/inventory-movements',
    );
    await cliente.listarSaldos();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/inventory-balances',
    );
  });

  it('cobre extrato, conciliação, revisão e capacidade de cobrança', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ id: 'r-1' });
    await cliente.criarLinhaExtrato({
      statementDate: '2026-01-01', description: 'Banco', amountCents: 1000,
      externalReference: 'REF-1',
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/statement-lines',
    );
    await cliente.listarLinhasExtrato();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/statement-lines',
    );

    await cliente.conciliar({
      statementLineId: 'e-1', journalLineId: 'linha-1',
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/reconciliations',
    );
    expect(ultimaChamada(fetchImpl).body).toEqual({
      statementLineId: 'e-1', journalLineId: 'linha-1',
    });

    await cliente.revisarConciliacao('r-1', {
      actor: 'auditor', note: 'Divergência conferida',
    });
    const revisao = ultimaChamada(fetchImpl);
    expect(revisao.url).toBe(
      'http://iavendai/api/v1/iavendai/reconciliations/r-1/review',
    );
    expect(revisao.body).toEqual({
      actor: 'auditor', note: 'Divergência conferida',
    });
    await cliente.listarConciliacoes();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/reconciliations',
    );

    await cliente.cobrar({ statementLineId: 'e-1' });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/payments/charge',
    );
  });

  it('cobre períodos, fechamento e os três relatórios', async () => {
    const { cliente, fetchImpl } = clienteComFetch({ id: 'p-1' });
    await cliente.criarPeriodo({
      code: '2026-01', startsAt: '2026-01-01T00:00:00Z',
      endsAt: '2026-01-31T23:59:59Z',
    });
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/periods',
    );
    await cliente.listarPeriodos();
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/periods',
    );
    await cliente.buscarPeriodo('p-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/periods/p-1',
    );
    await cliente.fecharPeriodo('p-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/periods/p-1/close',
    );

    await cliente.relatorioBalanco('p-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/reports/balance-sheet?periodId=p-1',
    );
    await cliente.relatorioResultado('p-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/reports/income-statement?periodId=p-1',
    );
    await cliente.relatorioFluxo('p-1');
    expect(ultimaChamada(fetchImpl).url).toBe(
      'http://iavendai/api/v1/iavendai/reports/cash-flow?periodId=p-1',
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
      'http://iavendai/api/v1/iavendai/visual-preferences',
    );
    expect(ultimaChamada(fetchImpl).method).toBe('GET');

    await cliente.salvarVisualPreferences({ ambiente: null, modo: 'claro' });
    const chamada = ultimaChamada(fetchImpl);
    expect(chamada.url).toBe(
      'http://iavendai/api/v1/iavendai/visual-preferences',
    );
    expect(chamada.method).toBe('PUT');
    expect(chamada.body).toEqual({ ambiente: null, modo: 'claro' });
  });

  it('mantém bloqueios fail-closed com a capacidade informada pelo backend', async () => {
    const fetchErro = vi.fn(async () => new Response(JSON.stringify({
      error: {
        code: 'CAPABILITY_NOT_PUBLISHED',
        message: 'detalhe interno',
        details: { capability: 'fiscal.document_process' },
      },
      trace_id: 'rastro',
    }), { status: 403, headers: { 'content-type': 'application/json' } }));
    const bloqueado = criarClienteIavendai('http://iavendai', 'token', fetchErro);
    const capturado = await bloqueado.emitirDocumento({}).catch((erro: unknown) => erro);
    expect(capturado).toBeInstanceOf(ApiError);
    expect(capturado).toMatchObject({
      status: 403,
      code: 'CAPABILITY_NOT_PUBLISHED',
    });
    expect((capturado as ApiError).capability).toBe('fiscal.document_process');
  });
});
