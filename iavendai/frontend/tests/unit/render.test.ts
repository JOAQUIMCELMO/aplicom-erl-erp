import { describe, expect, it } from 'vitest';
import {
  AVISO_HOMOLOGACAO, blocoHomologacao, escapar, renderContas,
  renderFechamento, renderHomologacao, renderInventario, renderLogin,
  renderMfa, renderShell, renderVisaoGeral,
} from '../../src/ui/render.js';
import type {
  Conta, Lancamento, Periodo,
} from '../../src/types.js';

const conta: Conta = {
  id: '11111111-1111-1111-1111-111111111111',
  code: '1.1.01', name: 'Caixa', type: 'asset', parentId: null,
  active: true, tenantId: 'tenant-1', createdAt: '2026-01-01T00:00:00.000Z',
};

const lancamento: Lancamento = {
  id: '22222222-2222-2222-2222-222222222222',
  entryDate: '2026-01-01T00:00:00.000Z', description: 'Aluguel', status: 'posted',
  periodId: null, totalDebitCents: 10000, totalCreditCents: 10000,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const periodo: Periodo = {
  id: '33333333-3333-3333-3333-333333333333',
  code: '2026-01', startsAt: '2026-01-01T00:00:00.000Z',
  endsAt: '2026-01-31T23:59:59.000Z', closedAt: '2026-02-01T00:00:00.000Z',
  notifications: [{
    executionId: 'exec-1', traceId: 'rastro-1',
    connectorVersion: '1.0.0', idempotencyKey: 'chave-1',
  }],
};

describe('renderização com APLICOM Vision', () => {
  it('escapa toda saída dinâmica', () => {
    expect(escapar('<script>alert(1)</script>'))
      .toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(escapar('&"\'')).toBe('&amp;&quot;&#39;');
    expect(escapar(null)).toBe('');
  });

  it('mantém aviso permanente de homologação em todas as telas', () => {
    const telas = [
      renderLogin(),
      renderMfa(),
      renderShell('visao-geral', renderVisaoGeral({
        contas: 1, lancamentos: 1, itensEstoque: 0, periodos: 0,
      })),
      renderShell('contas-lancamentos', renderContas({
        contas: [conta], lancamentos: [lancamento], reclassificacoes: [],
      })),
      renderShell('inventario', renderInventario({
        itens: [], locais: [], saldos: [], movimentacoes: [],
      })),
      renderShell('fechamento', renderFechamento({
        periodos: [], extratos: [], conciliacoes: [],
      })),
      renderShell('homologacao', renderHomologacao()),
    ];
    for (const tela of telas) {
      expect(tela).toContain('A HOMOLOGAR');
      expect(tela).toContain('fiscal.document_process');
      expect(tela).toContain('payment.charge');
      expect(tela).toContain('Nenhum documento fiscal é emitido');
      expect(tela).toContain('cobrança é realizada');
    }
    expect(blocoHomologacao()).toContain(AVISO_HOMOLOGACAO.slice(0, 40));
  });

  it('mostra as cinco seções e usa tokens do shell Vision', () => {
    const tela = renderShell('visao-geral', renderVisaoGeral({
      contas: 2, lancamentos: 1, itensEstoque: 1, periodos: 1,
    }));
    for (const secao of [
      'visao-geral', 'contas-lancamentos', 'inventario', 'fechamento',
      'homologacao',
    ]) {
      expect(tela).toContain(`data-secao="${secao}"`);
    }
    expect(tela).toContain('cm-shell__header');
    expect(tela).toContain('cm-shell__nav');
    expect(tela).toContain('cm-shell__main');
    expect(tela).toContain('cm-shell__footer');
    expect(tela).toContain('Indicadores do IAVENDAI');
  });

  it('apresenta hierarquia, reclassificação e lançamento balanceado', () => {
    const tela = renderContas({
      contas: [conta],
      lancamentos: [lancamento],
      reclassificacoes: [{
        id: 'r-1', accountId: conta.id, oldCode: '1.1', newCode: '1.1.01',
        validFrom: '2026-01-01', validTo: null, actor: 'gestor',
      }],
      contaSelecionada: conta,
      lancamentoSelecionado: lancamento,
    });
    expect(tela).toContain('1.1.01');
    expect(tela).toContain('Histórico de reclassificação');
    expect(tela).toContain('gestor');
    expect(tela).toContain('Lançamento balanceado');
    expect(tela).toContain('data-action="estornar"');
    expect(tela).toContain('data-action="tentar-emissao"');
    expect(tela).not.toContain('<input type="file"');
    expect(tela).not.toMatch(/fiscalToken|bankToken|apiKey|cardNumber|providerUrl/i);
  });

  it('mostra saldo, divergências, relatórios e rastro do fechamento', () => {
    const tela = renderFechamento({
      periodos: [periodo], periodoSelecionado: periodo, extratos: [], conciliacoes: [],
    });
    expect(tela).toContain('exec-1');
    expect(tela).toContain('rastro-1');
    expect(tela).toContain('email.send');
    expect(tela).toContain('Conciliação e revisão');
    expect(tela).toContain('data-action="gerar-relatorios"');
    expect(tela).toContain('CLASSIXPRESTO');
    expect(tela).toContain('CLASSIXPAY');
    expect(tela).toContain('data-action="tentar-cobranca"');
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
        contas: 1, lancamentos: 1, itensEstoque: 0, periodos: 0,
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
