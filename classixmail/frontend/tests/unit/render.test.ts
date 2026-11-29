import {
  densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { describe, expect, it } from 'vitest';
import {
  escapar, renderCampanhas, renderCaixas, renderDetalheCampanha,
  renderDestinatarios, renderDominios, renderErro, renderLogin, renderMfa,
  renderShell, renderTemplates, renderVisaoGeral,
} from '../../src/ui/render.js';

describe('renderização — apenas APLICOM Vision', () => {
  it('escapa HTML em texto e atributos', () => {
    expect(escapar('<img src=x onerror="alert(1)">')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;',
    );
    expect(escapar("O'Brian")).toBe('O&#39;Brian');
  });

  it('login usa tokens do APLICOM Vision e não contém segredos de provedor', () => {
    const html = renderLogin();
    expect(html).toContain(shellRegions.root);
    expect(html).toContain(visual.card);
    expect(html).toContain(visual.buttonPrimary);
    expect(html).not.toMatch(/client_secret|api[_-]?key|smtp|sendgrid|mailgun/i);
    expect(html).toContain('APLICOM_CLASSIXMAIL');
  });

  it('MFA e shell usam classes publicadas', () => {
    expect(renderMfa()).toContain(visual.input);
    const html = renderShell('campanhas', '<p>conteúdo</p>');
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
      caixas: 2,
      dominiosVerificados: 1,
      templatesAprovados: 3,
      campanhasEnviadas: 4,
    });
    expect(html).toContain('Caixas');
    expect(html).toContain('Domínios verificados');
    expect(html).toContain('Templates aprovados');
    expect(html).toContain('Campanhas enviadas');
    expect(html).toContain(visual.table);
  });

  it('caixas, domínios e templates escapam dados dinâmicos', () => {
    const caixas = renderCaixas([{
      id: 'c1', name: '<b>Caixa</b>', address: 'caixa<script>@exemplo.com',
      createdAt: '2026-01-01T00:00:00.000Z',
    }]);
    expect(caixas).not.toContain('<b>Caixa</b>');
    expect(caixas).toContain('&lt;b&gt;Caixa&lt;/b&gt;');
    expect(caixas).toContain('caixa&lt;script&gt;@exemplo.com');

    const dominios = renderDominios([{
      id: 'd1', domain: 'exemplo.com', status: 'verified',
      verifiedAt: '2026-01-02T00:00:00.000Z',
    }]);
    expect(dominios).toContain('Verificado');
    expect(dominios).toContain('data-action="verificar-dominio"');
    expect(dominios).toContain('name="evidence"');

    const templates = renderTemplates([{
      id: 't1', name: 'Modelo', subject: 'Olá', body: 'Corpo',
      status: 'approved',
    }]);
    expect(templates).toContain('Aprovado');
    expect(templates).toContain('data-action="aprovar-template"');
  });

  it('campanhas oferecem agendamento, envio e detalhe de envios', () => {
    const campanha = {
      id: 'cmp1', name: 'Campanha', mailboxId: 'c1', domainId: 'd1',
      templateId: 't1', status: 'sent',
      sentAt: '2026-01-03T00:00:00.000Z',
    };
    const html = renderCampanhas(
      [campanha],
      [{ id: 'c1', name: 'Caixa', address: 'caixa@exemplo.com' }],
      [{ id: 'd1', domain: 'exemplo.com', status: 'verified' }],
      [{ id: 't1', name: 'Modelo', subject: 'Olá', body: 'Corpo', status: 'approved' }],
    );
    expect(html).toContain('data-action="agendar-campanha"');
    expect(html).toContain('data-action="enviar-campanha"');
    expect(html).toContain('data-action="detalhar-campanha"');
    expect(html).toContain('name="recipients"');
    expect(html).toContain('Enviada');

    const detalhe = renderDetalheCampanha({
      campanha,
      envios: [{
        campaignId: 'cmp1', recipientId: 'r1', recipient: 'a@exemplo.com',
        executionId: 'exec-123', traceId: 'rastro-456', status: 'sent',
      }],
    });
    expect(detalhe).toContain('exec-123');
    expect(detalhe).toContain('rastro-456');
    expect(detalhe).toContain(visual.table);
  });

  it('destinatários mostram opt-out e escapam e-mail', () => {
    const html = renderDestinatarios(
      [{
        id: 'r1', campaignId: 'cmp1', email: 'ana<script>@exemplo.com',
        optOut: false,
      }],
      [{ id: 'cmp1', name: 'Campanha', mailboxId: 'c1', domainId: 'd1', templateId: 't1', status: 'draft' }],
      'cmp1',
    );
    expect(html).not.toContain('ana<script>');
    expect(html).toContain('ana&lt;script&gt;@exemplo.com');
    expect(html).toContain('data-action="opt-out"');
    expect(html).toContain('data-action="listar-destinatarios"');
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
      caixas: 2,
      dominiosVerificados: 1,
      templatesAprovados: 3,
      campanhasEnviadas: 4,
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
