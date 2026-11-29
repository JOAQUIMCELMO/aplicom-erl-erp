import {
  densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { describe, expect, it } from 'vitest';
import {
  escapar, renderContatos, renderDetalhe, renderErro, renderLogin,
  renderMfa, renderShell, renderVisaoGeral,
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
    expect(html).toContain('APLICOM_RCAFACIL');
  });

  it('MFA e shell usam classes publicadas', () => {
    expect(renderMfa()).toContain(visual.input);
    const html = renderShell('contatos', '<p>conteúdo</p>');
    expect(html).toContain(shellRegions.header);
    expect(html).toContain(shellRegions.nav);
    expect(html).toContain(shellRegions.main);
    expect(html).toContain(shellRegions.footer);
    expect(html).toContain(layout.container);
    expect(html).toContain(densities.confortavel);
    expect(html).toContain('aria-current="page"');
  });

  it('erro escapa mensagem recebida', () => {
    expect(renderErro('<script>x</script>')).toContain('&lt;script&gt;');
  });

  it('visão geral mostra previsão e metas sem interpretar dados', () => {
    const html = renderVisaoGeral(
      {
        por_etapa: [{ stage: 'proposal', quantidade: 1, valorCents: 12_345 }],
        total_cents: 12_345,
      },
      [{
        id: 'meta-1',
        ownerId: '<b>vendedor</b>',
        periodStart: '2026-01-01',
        periodEnd: '2026-12-31',
        targetCents: 100_000,
        atingido_cents: 10_000,
        percentual: 10,
      }],
    );
    expect(html).toContain(`R$\u00a0123,45`);
    expect(html).not.toContain('<b>vendedor</b>');
    expect(html).toContain('&lt;b&gt;vendedor&lt;/b&gt;');
  });

  it('lista de contatos escapa e-mail', () => {
    const html = renderContatos([{
      id: 'c1',
      name: 'Ana',
      email: 'ana<script>@exemplo.com',
      kind: 'person',
      createdAt: '2026-01-01T00:00:00.000Z',
    }]);
    expect(html).not.toContain('ana<script>');
    expect(html).toContain('ana&lt;script&gt;@exemplo.com');
  });

  it('detalhe mostra rastreio da execução e ações por status', () => {
    const html = renderDetalhe({
      oportunidade: {
        id: 'o1',
        contactId: 'c1',
        title: 'Negócio',
        amountCents: 100_000,
        stage: 'proposal',
        probability: 50,
        ownerId: 'vendedor',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      historico: [],
      atividades: [],
      propostas: [{
        id: 'p1',
        opportunityId: 'o1',
        version: 1,
        status: 'sent',
        content: 'Proposta aprovada',
        approvedBy: 'gerente',
        approvedAt: null,
        sentExecutionId: 'exec-123',
        sentTraceId: 'rastro-456',
        createdAt: '2026-01-01T00:00:00.000Z',
      }],
    });
    expect(html).toContain('exec-123');
    expect(html).toContain('rastro-456');
    expect(html).not.toContain('data-action="proposta-enviar"');
    expect(html).toContain(visual.table);
  });

  it('P5: oferece paleta pré-declarada e sinaliza preferência da empresa', () => {
    const html = renderShell('visao-geral', '<p>Conteúdo</p>', undefined, {
      ambiente: 'APC-CUSTOM-RCAFACIL-01',
      modo: 'claro',
      origem: 'empresa',
      escopoEscrita: 'usuario',
    });
    expect(html).toContain('value="APC-CUSTOM-RCAFACIL-01"');
    expect(html).toContain('Preferência da empresa — somente leitura');
    expect(html).not.toContain('style=');
  });

  it('P2: mensagens de login e MFA são exibidas e anunciadas', () => {
    const mensagem = { tipo: 'erro' as const, texto: 'Falha de acesso.' };
    expect(renderLogin(mensagem)).toContain('role="alert"');
    expect(renderLogin(mensagem)).toContain('Falha de acesso.');
    expect(renderMfa(mensagem)).toContain('role="alert"');
    expect(renderMfa(mensagem)).toContain('Falha de acesso.');
  });

  it('P2: acessibilidade estrutural em cartões e tabelas', () => {
    const html = renderVisaoGeral(
      {
        por_etapa: [{ stage: 'proposal', quantidade: 1, valorCents: 12_345 }],
        total_cents: 12_345,
      },
      [{
        id: 'meta-1',
        ownerId: '<b>vendedor</b>',
        periodStart: '2026-01-01',
        periodEnd: '2026-12-31',
        targetCents: 100_000,
        atingido_cents: 10_000,
        percentual: 10,
      }],
    );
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
