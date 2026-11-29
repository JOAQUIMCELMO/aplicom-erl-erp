import { describe, expect, it, vi } from 'vitest';
import type { FetchImpl } from '../../src/api/http.js';
import { criarClienteClassixmail } from '../../src/api/classixmail.js';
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
  const cliente = criarClienteClassixmail(
    'http://classixmail', 'token-da-sessao', fetchImpl as unknown as FetchImpl,
  );
  return { cliente, chamadas, fetchImpl };
}

describe('cliente da API do CLASSIXMAIL', () => {
  it('usa as rotas do backend e repassa o token em todas as chamadas', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.saude();
    await cliente.listarCaixas();
    await cliente.criarCaixa({ name: 'Principal', address: 'caixa@exemplo.com' });
    await cliente.listarDominios();
    await cliente.criarDominio({ domain: 'exemplo.com' });
    await cliente.verificarDominio('d-1', {
      actor: 'admin', evidence: 'aprovação interna',
    });
    await cliente.listarTemplates();
    await cliente.criarTemplate({
      name: 'Boas-vindas', subject: 'Olá', body: 'Corpo do modelo',
    });
    await cliente.aprovarTemplate('t-1', { actor: 'aprovador' });
    await cliente.listarCampanhas();
    await cliente.criarCampanha({
      name: 'Campanha',
      mailboxId: 'c-1',
      domainId: 'd-1',
      templateId: 't-1',
      recipients: ['a@exemplo.com', 'b@exemplo.com'],
    });
    await cliente.buscarCampanha('cmp-1');
    await cliente.listarEnvios('cmp-1');
    await cliente.agendarCampanha('cmp-1');
    await cliente.enviarCampanha('cmp-1');
    await cliente.listarDestinatarios('cmp-1');
    await cliente.marcarOptOut('r-1');
    await cliente.visualPreferences();
    await cliente.salvarVisualPreferences({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
    });

    const base = 'http://classixmail';
    expect(chamadas.map((c) => c.url)).toEqual([
      `${base}/health`,
      `${base}/api/v1/classixmail/mailboxes`,
      `${base}/api/v1/classixmail/mailboxes`,
      `${base}/api/v1/classixmail/domains`,
      `${base}/api/v1/classixmail/domains`,
      `${base}/api/v1/classixmail/domains/d-1/verify`,
      `${base}/api/v1/classixmail/templates`,
      `${base}/api/v1/classixmail/templates`,
      `${base}/api/v1/classixmail/templates/t-1/approve`,
      `${base}/api/v1/classixmail/campaigns`,
      `${base}/api/v1/classixmail/campaigns`,
      `${base}/api/v1/classixmail/campaigns/cmp-1`,
      `${base}/api/v1/classixmail/campaigns/cmp-1/sends`,
      `${base}/api/v1/classixmail/campaigns/cmp-1/schedule`,
      `${base}/api/v1/classixmail/campaigns/cmp-1/send`,
      `${base}/api/v1/classixmail/recipients?campaignId=cmp-1`,
      `${base}/api/v1/classixmail/recipients/r-1/opt-out`,
      `${base}/api/v1/classixmail/visual-preferences`,
      `${base}/api/v1/classixmail/visual-preferences`,
    ]);
    for (const chamada of chamadas) {
      expect((chamada.init.headers as Record<string, string>).Authorization)
        .toBe('Bearer token-da-sessao');
    }
  });

  it('envia os DTOs exatos de verificação, aprovação e criação', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.criarCaixa({ name: 'Caixa', address: 'caixa@exemplo.com' });
    await cliente.criarDominio({ domain: 'exemplo.com' });
    await cliente.verificarDominio('d-1', {
      actor: 'responsavel', evidence: 'evidência registrada',
    });
    await cliente.criarTemplate({
      name: 'Modelo', subject: 'Assunto', body: 'Corpo',
    });
    await cliente.aprovarTemplate('t-1', { actor: 'aprovador' });
    await cliente.criarCampanha({
      name: 'Campanha',
      mailboxId: 'c-1',
      domainId: 'd-1',
      templateId: 't-1',
      recipients: ['a@exemplo.com'],
    });
    await cliente.agendarCampanha('cmp-1');
    await cliente.enviarCampanha('cmp-1');
    await cliente.marcarOptOut('r-1');

    const corpos = chamadas.map((chamada) => JSON.parse(String(chamada.init.body)));
    expect(corpos).toEqual([
      { name: 'Caixa', address: 'caixa@exemplo.com' },
      { domain: 'exemplo.com' },
      { actor: 'responsavel', evidence: 'evidência registrada' },
      { name: 'Modelo', subject: 'Assunto', body: 'Corpo' },
      { actor: 'aprovador' },
      {
        name: 'Campanha', mailboxId: 'c-1', domainId: 'd-1',
        templateId: 't-1', recipients: ['a@exemplo.com'],
      },
      {},
      {},
      {},
    ]);
  });

  it('codifica identificadores e o filtro de campanha na consulta', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.buscarCampanha('cmp/1');
    await cliente.listarDestinatarios('cmp 1');
    expect(chamadas[0].url).toBe(
      'http://classixmail/api/v1/classixmail/campaigns/cmp%2F1',
    );
    expect(chamadas[1].url).toBe(
      'http://classixmail/api/v1/classixmail/recipients?campaignId=cmp%201',
    );
  });

  it('usa apenas URLs públicas e os padrões locais', () => {
    expect(lerConfig({})).toEqual({
      coreUrl: 'http://127.0.0.1:3000',
      classixmailUrl: 'http://127.0.0.1:3002',
    });
    expect(lerConfig({
      VITE_APLICOM_CORE_URL: 'http://core/',
      VITE_CLASSIXMAIL_API_URL: 'http://classixmail/',
    })).toEqual({
      coreUrl: 'http://core',
      classixmailUrl: 'http://classixmail',
    });
  });
});
