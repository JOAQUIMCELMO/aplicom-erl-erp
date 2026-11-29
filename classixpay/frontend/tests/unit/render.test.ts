import {
  densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { describe, expect, it } from 'vitest';
import {
  AVISO_HOMOLOGACAO, escapar, renderAssinaturas, renderCobrancas,
  renderConciliacao, renderDisputas, renderErro, renderLogin, renderMfa,
  renderReembolsos, renderShell, renderVisaoGeral,
} from '../../src/ui/render.js';

const cobranca = {
  id: 'c-1',
  orderReference: 'pedido-1',
  idempotencyKey: 'idem-1',
  amountCents: 12000,
  currency: 'BRL',
  dueDate: '2026-12-01',
  customerEmail: 'cliente@exemplo.com',
  status: 'pending_homologacao',
};

describe('renderização — apenas APLICOM Vision', () => {
  it('escapa HTML em texto e atributos', () => {
    expect(escapar('<img src=x onerror="alert(1)">')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;',
    );
    expect(escapar("O'Brian")).toBe('O&#39;Brian');
  });

  it('mantém aviso visível de que pagamentos não estão homologados', () => {
    expect(AVISO_HOMOLOGACAO).toContain('A HOMOLOGAR');
    expect(AVISO_HOMOLOGACAO).toContain('payment.charge');
    expect(AVISO_HOMOLOGACAO).toContain('payment.refund');
    expect(AVISO_HOMOLOGACAO).toContain('payment.webhook_ingest');
    expect(AVISO_HOMOLOGACAO).toContain('Nenhum pagamento é confirmado');
    for (const html of [renderLogin(), renderMfa(), renderShell('visao-geral', '')]) {
      expect(html).toContain('A HOMOLOGAR');
      expect(html).toContain('Nenhum pagamento é confirmado');
      expect(html).toContain(visual.badgeWarning);
    }
  });

  it('login usa tokens do APLICOM Vision e não contém segredos de provedor', () => {
    const html = renderLogin();
    expect(html).toContain(shellRegions.root);
    expect(html).toContain(visual.card);
    expect(html).toContain(visual.buttonPrimary);
    expect(html).toContain('APLICOM_CLASSIXPAY');
    expect(html).not.toMatch(/client_secret|api[_-]?key|smtp|sendgrid|mailgun/i);
    expect(html).not.toMatch(/card[\s_-]?number|\bcvv\b|\bpan\b/i);
  });

  it('MFA e shell usam classes publicadas', () => {
    expect(renderMfa()).toContain(visual.input);
    const html = renderShell('cobrancas', '<p>conteúdo</p>');
    expect(html).toContain(shellRegions.header);
    expect(html).toContain(shellRegions.nav);
    expect(html).toContain(shellRegions.main);
    expect(html).toContain(shellRegions.footer);
    expect(html).toContain(layout.container);
    expect(html).toContain(layout.sections);
    expect(html).toContain(densities.confortavel);
    expect(html).toContain('aria-current="page"');
  });

  it('erro escapa mensagem recebida', () => {
    expect(renderErro('<script>x</script>')).toContain('&lt;script&gt;');
  });

  it('visão geral mostra os quatro contadores pedidos', () => {
    const html = renderVisaoGeral({
      cobrancas: 2, assinaturas: 1, reembolsos: 3, disputas: 4,
    });
    expect(html).toContain('Cobranças registradas');
    expect(html).toContain('Assinaturas');
    expect(html).toContain('Reembolsos registrados');
    expect(html).toContain('Disputas');
    expect(html).toContain(visual.table);
  });

  it('cobranças escapam dados e oferecem autorização e aviso por e-mail', () => {
    const html = renderCobrancas([{
      ...cobranca,
      orderReference: '<b>pedido</b>',
      customerEmail: 'cliente<script>@exemplo.com',
    }]);
    expect(html).not.toContain('<b>pedido</b>');
    expect(html).toContain('&lt;b&gt;pedido&lt;/b&gt;');
    expect(html).toContain('cliente&lt;script&gt;@exemplo.com');
    expect(html).toContain('data-action="criar-cobranca"');
    expect(html).toContain('data-action="autorizar-cobranca"');
    expect(html).toContain('data-action="notificar-cobranca"');
    expect(html).toContain('Aguardando homologação');
    expect(html).toContain('idem-1');
  });

  it('assinaturas mostram eventos e ações internas', () => {
    const html = renderAssinaturas([{
      id: 'a-1', name: 'Mensal', amountCents: 9900, currency: 'BRL',
      cycle: 'monthly', status: 'active',
      events: [{ type: 'pause', actor: 'gestor', at: '2026-01-01T00:00:00.000Z' }],
    }]);
    expect(html).toContain('data-action="pausar-assinatura"');
    expect(html).toContain('data-action="cancelar-assinatura"');
    expect(html).toContain('data-action="renovar-assinatura"');
    expect(html).toContain('gestor');
    expect(html).toContain(visual.list);
  });

  it('reembolsos, conciliação e disputas escapam dados dinâmicos', () => {
    const reembolsos = renderReembolsos([{
      id: 'r-1', chargeId: 'c-1', amountCents: 1000,
      actor: '<script>gestor</script>', reason: 'pedido',
      status: 'pending_homologacao',
    }], [cobranca]);
    expect(reembolsos).toContain('&lt;script&gt;gestor&lt;/script&gt;');
    expect(reembolsos).toContain('data-action="criar-reembolso"');
    expect(reembolsos).toContain('data-action="autorizar-reembolso"');

    const conciliacao = renderConciliacao([{
      chargeId: 'c-1', externalId: 'ext<script>', differenceCents: 200,
      status: 'divergente',
    }], [cobranca]);
    expect(conciliacao).toContain('ext&lt;script&gt;');
    expect(conciliacao).toContain('data-action="criar-extrato"');
    expect(conciliacao).toContain('data-action="executar-conciliacao"');

    const disputas = renderDisputas([{
      id: 'd-1', chargeId: 'c-1', reason: 'contestação', evidence: 'doc',
      responsible: 'gestor', deadline: '2026-12-10',
    }], [cobranca]);
    expect(disputas).toContain('data-action="criar-disputa"');
    expect(disputas).toContain('gestor');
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
      cobrancas: 2, assinaturas: 1, reembolsos: 3, disputas: 4,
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
