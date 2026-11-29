import { describe, expect, it, vi } from 'vitest';
import type { FetchImpl } from '../../src/api/http.js';
import { criarClienteClassixpresto } from '../../src/api/classixpresto.js';
import { lerConfig } from '../../src/config.js';

function ambiente() {
  const chamadas: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    return new Response('{}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  const cliente = criarClienteClassixpresto(
    'http://classixpresto', 'token-da-sessao', fetchImpl as unknown as FetchImpl,
  );
  return { cliente, chamadas, fetchImpl };
}

describe('cliente da API do CLASSIXPRESTO', () => {
  it('usa as rotas do backend e repassa o token em todas as chamadas', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.saude();
    await cliente.listarPoliticas();
    await cliente.criarPolitica({
      category: 'transporte', costCenter: 'CC-1', maxAutoApproveCents: 1000,
      firstApprover: 'gestor', secondApprover: 'diretor',
      secondThresholdCents: 10000, recipientEmail: 'gestor@exemplo.com',
    });
    await cliente.listarDespesas();
    await cliente.criarDespesa({
      description: 'Despesa', amountCents: 1500, currency: 'BRL',
      category: 'transporte', costCenter: 'CC-1',
      spentAt: '2026-11-26T12:00:00.000Z', receiptKey: 'recibo-1',
    });
    await cliente.buscarDespesa('d/1');
    await cliente.submeterDespesa('d-1', { actor: 'gestor' });
    await cliente.aprovarDespesa('d-1', { actor: 'gestor', parecer: 'Ok' });
    await cliente.rejeitarDespesa('d-1', { actor: 'gestor', parecer: 'Não' });
    await cliente.processarDocumento('d-1');
    await cliente.reembolsar('d-1');
    await cliente.listarAdiantamentos();
    await cliente.criarAdiantamento({
      collaboratorKey: 'ana', amountCents: 50000, currency: 'BRL',
    });
    await cliente.baixarAdiantamento('d-1', { advanceId: 'a-1', actor: 'gestor' });
    await cliente.listarFechamentos();
    await cliente.criarFechamento({
      period: '2026-11', closesAt: '2026-11-30T23:59:00.000Z',
    });
    await cliente.fecharPeriodo('c-1', { actor: 'gestor' });
    await cliente.reabrirPeriodo('c 1', {
      actor: 'gestor', justification: 'Ajuste autorizado',
    });
    await cliente.gerarLote({ period: '2026-11' });
    await cliente.listarLotes();
    await cliente.listarEventos('d-1');

    const base = 'http://classixpresto';
    const api = `${base}/api/v1/classixpresto`;
    expect(chamadas.map((chamada) => chamada.url)).toEqual([
      `${base}/health`,
      `${api}/policies`,
      `${api}/policies`,
      `${api}/expenses`,
      `${api}/expenses`,
      `${api}/expenses/d%2F1`,
      `${api}/expenses/d-1/submit`,
      `${api}/expenses/d-1/approve`,
      `${api}/expenses/d-1/reject`,
      `${api}/expenses/d-1/process-document`,
      `${api}/expenses/d-1/reimburse`,
      `${api}/advances`,
      `${api}/advances`,
      `${api}/expenses/d-1/settle-advance`,
      `${api}/closings`,
      `${api}/closings`,
      `${api}/closings/c-1/close`,
      `${api}/closings/c%201/reopen`,
      `${api}/accounting-batches`,
      `${api}/accounting-batches`,
      `${api}/expenses/d-1/events`,
    ]);
    for (const chamada of chamadas) {
      expect((chamada.init.headers as Record<string, string>).Authorization)
        .toBe('Bearer token-da-sessao');
    }
  });

  it('envia os DTOs exatos de políticas, despesas, adiantamentos e fechamentos', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.criarPolitica({
      category: 'transporte', maxAutoApproveCents: 1000,
      firstApprover: 'gestor', secondApprover: 'diretor',
      secondThresholdCents: 10000, recipientEmail: 'gestor@exemplo.com',
    });
    await cliente.criarDespesa({
      description: 'Despesa', amountCents: 1500, currency: 'BRL',
      category: 'transporte', costCenter: 'CC-1',
      spentAt: '2026-11-26T12:00:00.000Z', receiptKey: 'recibo-1',
      advanceId: 'a-1',
    });
    await cliente.submeterDespesa('d-1', { actor: 'gestor' });
    await cliente.aprovarDespesa('d-1', { actor: 'gestor' });
    await cliente.rejeitarDespesa('d-1', { actor: 'gestor', parecer: 'Não' });
    await cliente.processarDocumento('d-1');
    await cliente.reembolsar('d-1');
    await cliente.criarAdiantamento({
      collaboratorKey: 'ana', amountCents: 50000, currency: 'BRL',
    });
    await cliente.baixarAdiantamento('d-1', { advanceId: 'a-1', actor: 'gestor' });
    await cliente.criarFechamento({
      period: '2026-11', closesAt: '2026-11-30T23:59:00.000Z',
    });
    await cliente.fecharPeriodo('c-1', { actor: 'gestor' });
    await cliente.reabrirPeriodo('c-1', {
      actor: 'gestor', justification: 'Ajuste autorizado',
    });
    await cliente.gerarLote({ period: '2026-11' });

    const corpos = chamadas.map((chamada) => JSON.parse(String(chamada.init.body)));
    expect(corpos).toEqual([
      {
        category: 'transporte', maxAutoApproveCents: 1000,
        firstApprover: 'gestor', secondApprover: 'diretor',
        secondThresholdCents: 10000, recipientEmail: 'gestor@exemplo.com',
      },
      {
        description: 'Despesa', amountCents: 1500, currency: 'BRL',
        category: 'transporte', costCenter: 'CC-1',
        spentAt: '2026-11-26T12:00:00.000Z', receiptKey: 'recibo-1',
        advanceId: 'a-1',
      },
      { actor: 'gestor' },
      { actor: 'gestor' },
      { actor: 'gestor', parecer: 'Não' },
      {},
      {},
      { collaboratorKey: 'ana', amountCents: 50000, currency: 'BRL' },
      { advanceId: 'a-1', actor: 'gestor' },
      { period: '2026-11', closesAt: '2026-11-30T23:59:00.000Z' },
      { actor: 'gestor' },
      { actor: 'gestor', justification: 'Ajuste autorizado' },
      { period: '2026-11' },
    ]);
  });

  it('usa apenas URLs públicas e os padrões locais', () => {
    expect(lerConfig({})).toEqual({
      coreUrl: 'http://127.0.0.1:3000',
      classixprestoUrl: 'http://127.0.0.1:3006',
    });
    expect(lerConfig({
      VITE_APLICOM_CORE_URL: 'http://core/',
      VITE_CLASSIXPRESTO_API_URL: 'http://classixpresto/',
    })).toEqual({
      coreUrl: 'http://core',
      classixprestoUrl: 'http://classixpresto',
    });
  });
});
