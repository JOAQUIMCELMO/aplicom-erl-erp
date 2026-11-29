import { describe, expect, it, vi } from 'vitest';
import type { FetchImpl } from '../../src/api/http.js';
import { criarClienteClassixpay } from '../../src/api/classixpay.js';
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
  const cliente = criarClienteClassixpay(
    'http://classixpay', 'token-da-sessao', fetchImpl as unknown as FetchImpl,
  );
  return { cliente, chamadas, fetchImpl };
}

describe('cliente da API do CLASSIXPAY', () => {
  it('usa as rotas do backend e repassa o token em todas as chamadas', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.saude();
    await cliente.listarCobrancas();
    await cliente.criarCobranca({
      orderReference: 'pedido-1', amountCents: 12000, currency: 'BRL',
      dueDate: '2026-12-01', customerEmail: 'cliente@exemplo.com',
    });
    await cliente.buscarCobranca('c-1');
    await cliente.autorizarCobranca('c-1');
    await cliente.notificarCobranca('c-1', { message: 'Aviso' });
    await cliente.listarAssinaturas();
    await cliente.criarAssinatura({
      name: 'Mensal', amountCents: 9900, currency: 'BRL', cycle: 'monthly',
    });
    await cliente.pausarAssinatura('a-1', { actor: 'gestor' });
    await cliente.cancelarAssinatura('a-1', { actor: 'gestor' });
    await cliente.renovarAssinatura('a-1', { actor: 'gestor' });
    await cliente.listarReembolsos();
    await cliente.criarReembolso({
      chargeId: 'c-1', amountCents: 1000, actor: 'gestor', reason: 'pedido',
    });
    await cliente.autorizarReembolso('r-1');
    await cliente.criarExtrato({
      chargeId: 'c-1', externalId: 'ext-1', amountCents: 9900, currency: 'BRL',
      occurredAt: '2026-12-01',
    });
    await cliente.executarConciliacao();
    await cliente.listarRevisoes();
    await cliente.listarDisputas();
    await cliente.criarDisputa({
      chargeId: 'c-1', reason: 'contestação', evidence: 'documento',
      responsible: 'gestor', deadline: '2026-12-10',
    });
    await cliente.visualPreferences();
    await cliente.salvarVisualPreferences({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
    });

    const base = 'http://classixpay';
    const api = `${base}/api/v1/classixpay`;
    expect(chamadas.map((chamada) => chamada.url)).toEqual([
      `${base}/health`,
      `${api}/charges`,
      `${api}/charges`,
      `${api}/charges/c-1`,
      `${api}/charges/c-1/authorize`,
      `${api}/charges/c-1/notify`,
      `${api}/subscriptions`,
      `${api}/subscriptions`,
      `${api}/subscriptions/a-1/pause`,
      `${api}/subscriptions/a-1/cancel`,
      `${api}/subscriptions/a-1/renew`,
      `${api}/refunds`,
      `${api}/refunds`,
      `${api}/refunds/r-1/authorize`,
      `${api}/statements`,
      `${api}/reconciliation`,
      `${api}/reconciliation/reviews`,
      `${api}/disputes`,
      `${api}/disputes`,
      `${api}/visual-preferences`,
      `${api}/visual-preferences`,
    ]);
    for (const chamada of chamadas) {
      expect((chamada.init.headers as Record<string, string>).Authorization)
        .toBe('Bearer token-da-sessao');
    }
  });

  it('envia os DTOs exatos de criação, eventos e conciliação', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.criarCobranca({
      orderReference: 'pedido-1', amountCents: 12000, currency: 'BRL',
      dueDate: '2026-12-01', customerEmail: 'cliente@exemplo.com',
    });
    await cliente.notificarCobranca('c-1', { message: 'Aviso' });
    await cliente.criarAssinatura({
      name: 'Semanal', amountCents: 500, currency: 'BRL', cycle: 'weekly',
    });
    await cliente.pausarAssinatura('a-1', { actor: 'gestor' });
    await cliente.criarReembolso({
      chargeId: 'c-1', amountCents: 1000, actor: 'gestor', reason: 'pedido',
    });
    await cliente.criarExtrato({
      chargeId: 'c-1', externalId: 'ext-1', amountCents: 9900, currency: 'BRL',
      occurredAt: '2026-12-01',
    });
    await cliente.executarConciliacao();
    await cliente.criarDisputa({
      chargeId: 'c-1', reason: 'contestação', evidence: 'documento',
      responsible: 'gestor', deadline: '2026-12-10',
    });

    const corpos = chamadas.map((chamada) => JSON.parse(String(chamada.init.body)));
    expect(corpos).toEqual([
      {
        orderReference: 'pedido-1', amountCents: 12000, currency: 'BRL',
        dueDate: '2026-12-01', customerEmail: 'cliente@exemplo.com',
      },
      { message: 'Aviso' },
      { name: 'Semanal', amountCents: 500, currency: 'BRL', cycle: 'weekly' },
      { actor: 'gestor' },
      { chargeId: 'c-1', amountCents: 1000, actor: 'gestor', reason: 'pedido' },
      {
        chargeId: 'c-1', externalId: 'ext-1', amountCents: 9900, currency: 'BRL',
        occurredAt: '2026-12-01',
      },
      {},
      {
        chargeId: 'c-1', reason: 'contestação', evidence: 'documento',
        responsible: 'gestor', deadline: '2026-12-10',
      },
    ]);
  });

  it('codifica identificadores de cobrança, assinatura e reembolso', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.buscarCobranca('c/1');
    await cliente.pausarAssinatura('a 1', { actor: 'gestor' });
    await cliente.autorizarReembolso('r/1');
    expect(chamadas[0].url).toBe(
      'http://classixpay/api/v1/classixpay/charges/c%2F1',
    );
    expect(chamadas[1].url).toBe(
      'http://classixpay/api/v1/classixpay/subscriptions/a%201/pause',
    );
    expect(chamadas[2].url).toBe(
      'http://classixpay/api/v1/classixpay/refunds/r%2F1/authorize',
    );
  });

  it('usa apenas URLs públicas e os padrões locais', () => {
    expect(lerConfig({})).toEqual({
      coreUrl: 'http://127.0.0.1:3000',
      classixpayUrl: 'http://127.0.0.1:3003',
    });
    expect(lerConfig({
      VITE_APLICOM_CORE_URL: 'http://core/',
      VITE_CLASSIXPAY_API_URL: 'http://classixpay/',
    })).toEqual({
      coreUrl: 'http://core',
      classixpayUrl: 'http://classixpay',
    });
  });
});
