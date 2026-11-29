import { describe, expect, it, vi } from 'vitest';
import type { FetchImpl } from '../../src/api/http.js';
import { criarClienteConvens } from '../../src/api/convens.js';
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
  const cliente = criarClienteConvens(
    'http://convens', 'token-da-sessao', fetchImpl as unknown as FetchImpl,
  );
  return { cliente, chamadas, fetchImpl };
}

describe('cliente da API do CONVENS', () => {
  it('usa as rotas do backend e repassa o token em todas as chamadas', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.saude();
    await cliente.listarContatos();
    await cliente.criarContato({
      name: 'Ana', email: 'ana@exemplo.com', phone: '11999999999',
      tipo: 'cliente', origem: 'site', consentimento: true,
    });
    await cliente.buscarContato('c/1');
    await cliente.anonimizarContato('c-1', { actor: 'gestor' });
    await cliente.vincularOportunidade('c-1', {
      oportunidadeRef: 'opp-1', actor: 'gestor',
    });
    await cliente.listarConversas();
    await cliente.criarConversa({
      contactId: 'c-1', channel: 'whatsapp', assunto: 'Pedido',
    });
    await cliente.buscarConversa('v 1');
    await cliente.atribuirConversa('v-1', {
      operator: 'operador', actor: 'gestor',
    });
    await cliente.encerrarConversa('v-1', { actor: 'gestor' });
    await cliente.listarEventosConversa('v-1');
    await cliente.adicionarTag('v-1', { tag: 'urgente', actor: 'gestor' });
    await cliente.listarTags('v-1');
    await cliente.registrarMensagem('v-1', {
      body: 'Recebido', actor: 'gestor',
    });
    await cliente.listarMensagens('v-1');
    await cliente.enviarWhatsapp('v-1', { message: 'Olá' });
    await cliente.notificarEmail('v-1', { message: 'Aviso' });
    await cliente.listarItensCatalogo();
    await cliente.criarItemCatalogo({
      sku: 'SKU-1', name: 'Produto', amountCents: 1000,
      currency: 'BRL', available: true,
    });
    await cliente.alternarDisponibilidade('i/1', {
      available: false, actor: 'gestor',
    });
    await cliente.listarPedidos();
    await cliente.criarPedido({
      conversationId: 'v-1',
      items: [{ sku: 'SKU-1', quantity: 2 }],
      actor: 'gestor',
    });
    await cliente.buscarPedido('o/1');
    await cliente.cobrarPedido('o/1');
    await cliente.visualPreferences();
    await cliente.salvarVisualPreferences({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
    });

    const base = 'http://convens';
    const api = `${base}/api/v1/convens`;
    expect(chamadas.map((chamada) => chamada.url)).toEqual([
      `${base}/health`,
      `${api}/contacts`,
      `${api}/contacts`,
      `${api}/contacts/c%2F1`,
      `${api}/contacts/c-1/anonimizar`,
      `${api}/contacts/c-1/vincular-oportunidade`,
      `${api}/conversations`,
      `${api}/conversations`,
      `${api}/conversations/v%201`,
      `${api}/conversations/v-1/assign`,
      `${api}/conversations/v-1/close`,
      `${api}/conversations/v-1/events`,
      `${api}/conversations/v-1/tags`,
      `${api}/conversations/v-1/tags`,
      `${api}/conversations/v-1/messages`,
      `${api}/conversations/v-1/messages`,
      `${api}/conversations/v-1/enviar-whatsapp`,
      `${api}/conversations/v-1/notificar-email`,
      `${api}/catalog-items`,
      `${api}/catalog-items`,
      `${api}/catalog-items/i%2F1/disponibilidade`,
      `${api}/orders`,
      `${api}/orders`,
      `${api}/orders/o%2F1`,
      `${api}/orders/o%2F1/charge`,
      `${api}/visual-preferences`,
      `${api}/visual-preferences`,
    ]);
    for (const chamada of chamadas) {
      expect((chamada.init.headers as Record<string, string>).Authorization)
        .toBe('Bearer token-da-sessao');
    }
  });

  it('envia os DTOs exatos de contatos, conversas, catálogo e pedidos', async () => {
    const { cliente, chamadas } = ambiente();
    await cliente.criarContato({
      name: 'Ana', email: 'ana@exemplo.com', phone: '11999999999',
      tipo: 'empresa_compradora', origem: 'indicacao', consentimento: true,
    });
    await cliente.anonimizarContato('c-1', { actor: 'gestor' });
    await cliente.vincularOportunidade('c-1', {
      oportunidadeRef: 'opp-1', actor: 'gestor',
    });
    await cliente.criarConversa({
      contactId: 'c-1', channel: 'email', assunto: 'Atendimento',
    });
    await cliente.atribuirConversa('v-1', {
      operator: 'operador', actor: 'gestor',
    });
    await cliente.encerrarConversa('v-1', { actor: 'gestor' });
    await cliente.adicionarTag('v-1', { tag: 'urgente', actor: 'gestor' });
    await cliente.registrarMensagem('v-1', {
      body: 'Recebido', actor: 'gestor',
    });
    await cliente.enviarWhatsapp('v-1', { message: 'Olá' });
    await cliente.notificarEmail('v-1', { message: 'Aviso' });
    await cliente.criarItemCatalogo({
      sku: 'SKU-1', name: 'Produto', amountCents: 1000,
      currency: 'BRL', available: true,
    });
    await cliente.alternarDisponibilidade('i-1', {
      available: false, actor: 'gestor',
    });
    await cliente.criarPedido({
      conversationId: 'v-1',
      items: [{ sku: 'SKU-1', quantity: 2 }],
      actor: 'gestor',
    });
    await cliente.cobrarPedido('o-1');

    const corpos = chamadas.map((chamada) => JSON.parse(String(chamada.init.body)));
    expect(corpos).toEqual([
      {
        name: 'Ana', email: 'ana@exemplo.com', phone: '11999999999',
        tipo: 'empresa_compradora', origem: 'indicacao', consentimento: true,
      },
      { actor: 'gestor' },
      { oportunidadeRef: 'opp-1', actor: 'gestor' },
      { contactId: 'c-1', channel: 'email', assunto: 'Atendimento' },
      { operator: 'operador', actor: 'gestor' },
      { actor: 'gestor' },
      { tag: 'urgente', actor: 'gestor' },
      { body: 'Recebido', actor: 'gestor' },
      { message: 'Olá' },
      { message: 'Aviso' },
      {
        sku: 'SKU-1', name: 'Produto', amountCents: 1000,
        currency: 'BRL', available: true,
      },
      { available: false, actor: 'gestor' },
      {
        conversationId: 'v-1',
        items: [{ sku: 'SKU-1', quantity: 2 }],
        actor: 'gestor',
      },
      {},
    ]);
  });

  it('usa apenas URLs públicas e os padrões locais', () => {
    expect(lerConfig({})).toEqual({
      coreUrl: 'http://127.0.0.1:3000',
      convensUrl: 'http://127.0.0.1:3004',
    });
    expect(lerConfig({
      VITE_APLICOM_CORE_URL: 'http://core/',
      VITE_CONVENS_API_URL: 'http://convens/',
    })).toEqual({
      coreUrl: 'http://core',
      convensUrl: 'http://convens',
    });
  });
});
