import {
  densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { describe, expect, it } from 'vitest';
import {
  AVISO_HOMOLOGACAO, escapar, renderAviso, renderCatalogo, renderContatos,
  renderConversas, renderErro, renderIntegracoes, renderLogin, renderMfa,
  renderPedidos, renderShell, renderVisaoGeral,
} from '../../src/ui/render.js';
import type {
  Contato, Conversa, DetalheConversa, ItemCatalogo, Pedido,
} from '../../src/types.js';

const contato: Contato = {
  id: 'c-1',
  name: 'Ana',
  email: 'ana@exemplo.com',
  phone: '11999999999',
  tipo: 'cliente',
  origem: 'site',
  oportunidadeRef: 'opp-1',
  consentimento: true,
  anonimizado: false,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const conversa: Conversa = {
  id: 'v-1',
  contactId: 'c-1',
  channel: 'whatsapp',
  assunto: 'Pedido',
  status: 'aberta',
  operator: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const detalhe: DetalheConversa = {
  conversa,
  eventos: [{ type: 'assign', actor: 'gestor', createdAt: '2026-01-01T00:00:00.000Z' }],
  tags: [{ tag: 'urgente', actor: 'gestor' }],
  mensagens: [{
    id: 'm-1', conversationId: 'v-1', direction: 'inbound',
    body: 'Recebido', status: 'registrada', createdAt: '2026-01-01T00:00:00.000Z',
  }],
};

const item: ItemCatalogo = {
  id: 'i-1', sku: 'SKU-1', name: 'Produto', amountCents: 12000,
  currency: 'BRL', available: true,
};

const pedido: Pedido = {
  id: 'o-1', conversationId: 'v-1', idempotencyKey: 'idem-1', totalCents: 24000,
  currency: 'BRL', status: 'pending_homologacao', actor: 'gestor',
  createdAt: '2026-01-01T00:00:00.000Z',
  items: [{ sku: 'SKU-1', name: 'Produto', quantity: 2, unitAmountCents: 12000 }],
};

describe('renderização — apenas APLICOM Vision', () => {
  it('escapa HTML em texto e atributos', () => {
    expect(escapar('<img src=x onerror="alert(1)">')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;',
    );
    expect(escapar("O'Brian")).toBe('O&#39;Brian');
  });

  it('mantém aviso visível sobre WhatsApp, cobrança e tipo Bolten', () => {
    for (const trecho of [
      'A HOMOLOGAR', 'whatsapp.send', 'payment.charge', 'tipo Bolten',
      'Nenhuma mensagem externa', 'Nenhum pagamento', 'email.send',
    ]) {
      expect(AVISO_HOMOLOGACAO).toContain(trecho);
    }
    for (const html of [
      renderLogin(), renderMfa(), renderShell('visao-geral', ''),
    ]) {
      expect(html).toContain('A HOMOLOGAR');
      expect(html).toContain('whatsapp.send');
      expect(html).toContain('payment.charge');
      expect(html).toContain('Nenhuma mensagem externa');
      expect(html).toContain(visual.badgeWarning);
    }
  });

  it('login usa tokens do APLICOM Vision e não contém credenciais', () => {
    const html = renderLogin();
    expect(html).toContain(shellRegions.root);
    expect(html).toContain(visual.card);
    expect(html).toContain(visual.buttonPrimary);
    expect(html).toContain('APLICOM_CONVENS');
    expect(html).not.toMatch(/client_secret|api[_-]?key|smtp|sendgrid|mailgun/i);
    expect(html).not.toMatch(/apiToken|clientSecret|whatsappToken|providerKey/i);
  });

  it('MFA e shell usam classes publicadas', () => {
    expect(renderMfa()).toContain(visual.input);
    const html = renderShell('contatos', '<p>conteúdo</p>');
    expect(html).toContain(shellRegions.header);
    expect(html).toContain(shellRegions.nav);
    expect(html).toContain(shellRegions.main);
    expect(html).toContain(shellRegions.footer);
    expect(html).toContain(layout.container);
    expect(html).toContain(layout.sections);
    expect(html).toContain(densities.confortavel);
    expect(html).toContain('aria-current="page"');
  });

  it('erro e aviso escapam mensagem recebida', () => {
    expect(renderErro('<script>x</script>')).toContain('&lt;script&gt;');
    expect(renderAviso('<script>x</script>')).toContain('&lt;script&gt;');
  });

  it('visão geral mostra os quatro contadores pedidos', () => {
    const html = renderVisaoGeral({
      contatos: 2, conversasAbertas: 1, pedidos: 3, itensCatalogo: 4,
    });
    expect(html).toContain('Contatos cadastrados');
    expect(html).toContain('Conversas abertas');
    expect(html).toContain('Pedidos registrados');
    expect(html).toContain('Itens de catálogo');
    expect(html).toContain(visual.table);
  });

  it('contatos mostram consentimento, anonimização e metadado declarativo', () => {
    const html = renderContatos([{
      ...contato, name: '<b>Ana</b>', oportunidadeRef: '<opp>',
    }]);
    expect(html).not.toContain('<b>Ana</b>');
    expect(html).toContain('&lt;b&gt;Ana&lt;/b&gt;');
    expect(html).toContain('&lt;opp&gt;');
    expect(html).toContain('data-action="criar-contato"');
    expect(html).toContain('data-action="anonimizar-contato"');
    expect(html).toContain('data-action="vincular-oportunidade"');
    expect(html).toContain('Consentimento explícito');
    expect(html).toContain('Nenhuma chamada ao RCAFácil');
  });

  it('conversas mostram ações, eventos, tags e bloqueio de WhatsApp', () => {
    const html = renderConversas([conversa], [contato], detalhe);
    expect(html).toContain('data-action="criar-conversa"');
    expect(html).toContain('data-action="abrir-conversa"');
    expect(html).toContain('data-action="atribuir-conversa"');
    expect(html).toContain('data-action="encerrar-conversa"');
    expect(html).toContain('data-action="registrar-tag"');
    expect(html).toContain('data-action="registrar-mensagem"');
    expect(html).toContain('data-action="enviar-whatsapp"');
    expect(html).toContain('data-action="notificar-email"');
    expect(html).toContain('urgente');
    expect(html).toContain('Recebido');
    expect(html).toContain('Nenhuma mensagem externa é entregue');
  });

  it('catálogo e pedidos escapam dados e não confirmam pagamento', () => {
    const catalogo = renderCatalogo([{
      ...item, name: '<script>Produto</script>',
    }]);
    expect(catalogo).toContain('&lt;script&gt;Produto&lt;/script&gt;');
    expect(catalogo).toContain('data-action="criar-item-catalogo"');
    expect(catalogo).toContain('data-action="alternar-disponibilidade"');

    const pedidos = renderPedidos([{
      ...pedido, actor: '<b>gestor</b>',
    }], [conversa], [item]);
    expect(pedidos).toContain('&lt;b&gt;gestor&lt;/b&gt;');
    expect(pedidos).toContain('data-action="criar-pedido"');
    expect(pedidos).toContain('data-action="cobrar-pedido"');
    expect(pedidos).toContain('Aguardando homologação');
    expect(pedidos).toContain('240,00');
  });

  it('integrações declaram as três dependências sem mostrar credencial', () => {
    const html = renderIntegracoes();
    expect(html).toContain('RCAFácil');
    expect(html).toContain('CLASSIXMAIL');
    expect(html).toContain('CLASSIXPAY');
    expect(html).toContain('A HOMOLOGAR');
    expect(html).toContain('Nenhuma credencial é exibida');
    expect(html).not.toMatch(/apiToken|clientSecret|whatsappToken|providerKey/i);
  });

  it('P2: mensagens de login e MFA são exibidas e anunciadas', () => {
    const mensagem = { tipo: 'erro' as const, texto: 'Falha de acesso.' };
    expect(renderLogin(mensagem)).toContain('role="alert"');
    expect(renderLogin(mensagem)).toContain('Falha de acesso.');
    expect(renderMfa(mensagem)).toContain('role="alert"');
    expect(renderMfa(mensagem)).toContain('Falha de acesso.');
  });

  it('P2: acessibilidade estrutural em cartões e tabelas', () => {
    const html = renderVisaoGeral({
      contatos: 2, conversasAbertas: 1, pedidos: 3, itensCatalogo: 4,
    });
    expect(html).toMatch(/<h2\b/);
    expect(html).toContain('<caption');
    expect(html).toContain('scope="col"');
  });

  it('P3: link de pulo e main identificados no shell', () => {
    const html = renderShell('visao-geral', '<p>conteúdo</p>');
    expect(html).toContain('class="cm-skip-link"');
    expect(html).toContain('href="#conteudo"');
    expect(html).toContain('Pular para o conteúdo');
    expect(html).toMatch(/<main[^>]*id="conteudo"/);
  });

  it('P3: autenticação declara autocomplete e MFA usa teclado numérico', () => {
    const login = renderLogin();
    expect(login).toContain('autocomplete="username"');
    expect(login).toContain('autocomplete="current-password"');
    expect(login).toContain('autocomplete="off"');
    const mfa = renderMfa();
    expect(mfa).toContain('autocomplete="one-time-code"');
    expect(mfa).toContain('inputmode="numeric"');
    expect(mfa).toContain('maxlength="6"');
  });
});
