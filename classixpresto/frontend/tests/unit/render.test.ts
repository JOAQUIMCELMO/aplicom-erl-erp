import {
  densities, layout, shellRegions, visual,
} from '@aplicom/vision';
import { describe, expect, it } from 'vitest';
import {
  AVISO_HOMOLOGACAO, escapar, renderAdiantamentosFechamento,
  renderAviso, renderErro, renderExportacao, renderHomologacao,
  renderLogin, renderMfa, renderPoliticasDespesas, renderShell,
  renderVisaoGeral,
} from '../../src/ui/render.js';
import type {
  Adiantamento, Despesa, EventoDespesa, Fechamento, LoteContabil, Politica,
} from '../../src/types.js';

const politica: Politica = {
  id: 'p-1', category: 'transporte', costCenter: 'CC-1',
  maxAutoApproveCents: 1000, firstApprover: 'gestor',
  secondApprover: 'diretor', secondThresholdCents: 10000,
  recipientEmail: 'gestor@exemplo.com',
};

const despesa: Despesa = {
  id: 'd-1', description: '<b>Despesa</b>', amountCents: 1500,
  currency: 'BRL', category: 'transporte', costCenter: 'CC-1',
  spentAt: '2026-11-26T12:00:00.000Z', receiptKey: 'recibo-1',
  status: 'draft', requiredApprover: null,
  createdAt: '2026-11-26T12:00:00.000Z',
};

const adiantamento: Adiantamento = {
  id: 'a-1', collaboratorKey: 'ana', amountCents: 50000,
  currency: 'BRL', balanceCents: 50000,
};

const fechamento: Fechamento = {
  id: 'f-1', period: '2026-11', closesAt: '2026-11-30T23:59:00.000Z',
  status: 'open',
};

const lote: LoteContabil = {
  id: 'l-1', period: '2026-11', totalCents: 1500, count: 1,
  lines: [{ expenseId: 'd-1' }], createdAt: '2026-11-26T12:00:00.000Z',
};

const eventos: EventoDespesa[] = [
  { type: 'approve', actor: 'gestor', createdAt: '2026-11-26T12:00:00.000Z' },
];

describe('renderização — apenas APLICOM Vision', () => {
  it('escapa HTML em texto e atributos', () => {
    expect(escapar('<img src=x onerror="alert(1)">')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;',
    );
    expect(escapar("O'Brian")).toBe('O&#39;Brian');
  });

  it('mantém aviso permanente sobre fiscal.document_process e payment.refund', () => {
    for (const trecho of [
      'A HOMOLOGAR', 'fiscal.document_process', 'payment.refund',
      'Nenhum documento foi validado', 'nenhum reembolso foi realizado',
      'email.send', 'demo determinística', 'Somente aprovações e rejeições',
    ]) {
      expect(AVISO_HOMOLOGACAO).toContain(trecho);
    }
    for (const html of [
      renderLogin(), renderMfa(), renderShell('visao-geral', ''),
    ]) {
      expect(html).toContain('A HOMOLOGAR');
      expect(html).toContain('fiscal.document_process');
      expect(html).toContain('payment.refund');
      expect(html).toContain('Nenhum documento foi validado');
      expect(html).toContain('nenhum reembolso foi realizado');
      expect(html).toContain(visual.badgeWarning);
    }
  });

  it('login usa tokens do APLICOM Vision e não contém credenciais', () => {
    const html = renderLogin();
    expect(html).toContain(shellRegions.root);
    expect(html).toContain(visual.card);
    expect(html).toContain(visual.buttonPrimary);
    expect(html).toContain('APLICOM_CLASSIXPRESTO');
    expect(html).not.toMatch(/client_secret|api[_-]?key|smtp:\/\/|sendgrid|mailgun/i);
    expect(html).not.toMatch(/fiscalToken|bankToken|apiKey|cardNumber/i);
  });

  it('MFA e shell usam classes publicadas', () => {
    expect(renderMfa()).toContain(visual.input);
    const html = renderShell('exportacao', '<p>conteúdo</p>');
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

  it('visão geral mostra os quatro contadores e o aviso', () => {
    const html = renderVisaoGeral({
      despesas: 2, pendencias: 1, adiantamentos: 3, lotes: 4,
    });
    expect(html).toContain('Despesas registradas');
    expect(html).toContain('Aprovações pendentes');
    expect(html).toContain('Adiantamentos ativos');
    expect(html).toContain('Lotes contábeis');
    expect(html).toContain(visual.table);
    expect(html).toContain('Nenhum documento foi validado');
  });

  it('políticas e despesas mostram criação, aprovação e bloqueios seguros', () => {
    const html = renderPoliticasDespesas(
      [politica], [{ ...despesa, description: '<b>Despesa</b>' }], 'd-1', eventos,
    );
    expect(html).not.toContain('<b>Despesa</b>');
    expect(html).toContain('&lt;b&gt;Despesa&lt;/b&gt;');
    expect(html).toContain('data-action="criar-politica"');
    expect(html).toContain('name="maxAutoApproveCents"');
    expect(html).toContain('name="secondThresholdCents"');
    expect(html).toContain('name="recipientEmail"');
    expect(html).toContain('data-action="criar-despesa"');
    expect(html).toContain('name="receiptKey"');
    expect(html).toContain('name="spentAt"');
    expect(html).toContain('data-action="submeter-despesa"');
    expect(html).toContain('data-action="aprovar-despesa"');
    expect(html).toContain('data-action="rejeitar-despesa"');
    expect(html).toContain('data-action="processar-documento"');
    expect(html).toContain('data-action="reembolsar"');
    expect(html).toContain('bloqueado');
    expect(html).toContain('Auditoria da despesa');
    expect(html).toContain('approve');
    expect(html).toContain('R$');
  });

  it('adiantamentos e fechamento mostram saldo, baixa e exceção justificada', () => {
    const html = renderAdiantamentosFechamento([adiantamento], [fechamento]);
    expect(html).toContain('Saldos por colaborador');
    expect(html).toContain('ana');
    expect(html).toContain('Baixa na prestação de contas');
    expect(html).toContain('data-action="criar-adiantamento"');
    expect(html).toContain('data-action="baixar-adiantamento"');
    expect(html).toContain('name="advanceId"');
    expect(html).toContain('name="justification"');
    expect(html).toContain('data-action="fechar-periodo"');
    expect(html).toContain('data-action="reabrir-periodo"');
    expect(html).toContain('2026-11');
    expect(html).toContain('Nenhum reembolso é realizado');
  });

  it('exportação agrega o período sem expor outro tenant', () => {
    const html = renderExportacao([lote]);
    expect(html).toContain('data-action="gerar-lote"');
    expect(html).toContain('Nenhum dado de outro tenant é exposto');
    expect(html).toContain('Lotes agregados');
    expect(html).toContain('15,00');
    expect(html).toContain(visual.table);
  });

  it('cada tela relevante repete o aviso com badge de homologação', () => {
    const telas = [
      renderVisaoGeral({ despesas: 0, pendencias: 0, adiantamentos: 0, lotes: 0 }),
      renderPoliticasDespesas([], []),
      renderAdiantamentosFechamento([], []),
      renderExportacao([]),
      renderHomologacao(),
    ];
    for (const html of telas) {
      expect(html).toContain('A HOMOLOGAR');
      expect(html).toContain(visual.badgeWarning);
      expect(html).toContain('fiscal.document_process');
      expect(html).toContain('payment.refund');
    }
  });

  it('homologação declara as três capacidades sem credencial', () => {
    const html = renderHomologacao();
    expect(html).toContain('email.send');
    expect(html).toContain('Executável — demo determinística');
    expect(html).toContain('fiscal.document_process');
    expect(html).toContain('payment.refund');
    expect(html).toContain('A HOMOLOGAR');
    expect(html).toContain('Nenhuma credencial fiscal');
    expect(html).not.toMatch(/fiscalToken|bankToken|apiKey|cardNumber/i);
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
      despesas: 2, pendencias: 1, adiantamentos: 3, lotes: 4,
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
