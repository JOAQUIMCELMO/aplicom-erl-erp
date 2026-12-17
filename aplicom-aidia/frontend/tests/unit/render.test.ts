import { describe, expect, it } from 'vitest';
import {
  renderConsumo, renderEvals, renderFinops, renderHomologacao, renderLimites,
  renderLogin, renderMfa, renderPlanos, renderProtocolos, renderShell, texto,
} from '../../src/ui/render.js';

describe('AIDIA frontend — renderização APLICOM_V1', () => {
  it('usa shell e classes publicadas, sem estilo inline', () => {
    const html = renderShell('planos', '<p class="cm-muted">Teste</p>');
    expect(html).toContain('cm-shell__header');
    expect(html).toContain('cm-shell__nav');
    expect(html).toContain('cm-shell__main');
    expect(html).toContain('cm-shell__footer');
    expect(html).not.toContain('style=');
  });

  it('mantém login sem segredos de provedor', () => {
    const html = renderLogin();
    expect(html).toContain('data-form="login"');
    expect(html).toContain('type="password"');
    expect(html).not.toMatch(/sk-|api[_-]?key/i);
  });

  it('mostra capacidades bloqueadas e custo não informado', () => {
    const html = renderHomologacao(null);
    expect(html).toContain('ai.completion');
    expect(html).toContain('embedding.create');
    expect(html).toContain('payment.charge');
    expect(html).toContain('homologação ERL');
  });

  it('lista os cinco protocolos com OBDC em destaque e STANDBY_FIRST, sem estilo inline', () => {
    const codigos = ['OBDC', 'IIII', 'PPPP', 'OODA', 'EEEE'];
    const html = renderProtocolos({
      primario: 'OBDC',
      ativacao: {
        modo: 'STANDBY_FIRST', ativacaoEspontanea: false, gatilhoObrigatorio: true,
        confirmacaoParaGravacao: true, eventosEncerradosSemModelo: true,
      },
      protocolos: codigos.map((codigo, ordem) => ({
        codigo, ordem: ordem + 1, expansao: 'Observar · Orientar · Decidir · Agir',
        funcao: 'Função de controle.', mecanismo: 'Mecanismo executado.',
        adaptacaoErl: null,
      })),
    });

    expect(html).toContain('Protocolos de controle das ações');
    expect(html).toContain('cm-badge--success">OBDC<');
    expect(html).toContain('STANDBY_FIRST');
    expect(html).toContain('gatilho e confirmação');
    expect(html).toContain('<caption class="cm-muted">');
    expect(html).toContain('scope="col">Código');
    for (const codigo of codigos) expect(html).toContain(`>${codigo}</span>`);
    expect(html).not.toContain('style=');
    expect(renderProtocolos(null)).toContain('Selecione os protocolos');
  });

  it('escapa texto exibido', () => {
    expect(texto('<script>vazamento</script>')).toContain('&lt;script&gt;');
  });

  it('P6: mostra mensagem e aceita dicas de preenchimento em login e MFA', () => {
    const aviso = { tipo: 'erro' as const, texto: 'Credenciais recusadas pelo Core.' };
    const login = renderLogin(aviso);
    const mfa = renderMfa(aviso);
    expect(login).toContain('Credenciais recusadas pelo Core.');
    expect(login).toContain('role="alert"');
    expect(login).toContain('autocomplete="username"');
    expect(login).toContain('autocomplete="current-password"');
    expect(login).toContain('autocomplete="off"');
    expect(mfa).toContain('Credenciais recusadas pelo Core.');
    expect(mfa).toContain('autocomplete="one-time-code"');
    expect(mfa).toContain('inputmode="numeric"');
    expect(mfa).toContain('maxlength="6"');
  });

  it('P6: oferece link de pulo, títulos h2 e tabela com legenda e escopo', () => {
    const shell = renderShell('planos', '<p>Conteúdo</p>');
    expect(shell).toContain('class="cm-skip-link" href="#conteudo"');
    expect(shell).toContain('id="conteudo"');
    expect(shell).toContain('aria-label="Seções"');
    expect(shell).toContain('data-secao="evals"');
    expect(shell).toContain('data-secao="limites"');
    expect(shell).toContain('data-secao="protocolos"');

    const planos = renderPlanos([{
      id: 'p1', code: 'BASICO', name: 'Básico', description: 'Plano de teste',
      requestLimit: 10, tokenLimit: 100, priceCents: 1000,
      billingPeriod: 'mensal', active: true,
    }], null);
    expect(planos).toContain('<h2 class="cm-heading">Básico</h2>');
    expect(planos).not.toContain('<h3');

    const consumo = renderConsumo({
      periodo: { de: '2026-01-01', ate: '2026-02-01' },
      plano: 'Básico',
      totals: {
        requisicoes: 0, tokens: 0,
        custoInternoCentavos: null, cobrancaAlocadaCentavos: null,
      },
      itens: [],
    }, []);
    expect(consumo).toContain('<caption');
    expect(consumo).toContain('scope="col"');
  });

  it('FinOps mostra ranking, projeção e custo não informado pelo Core', () => {
    const html = renderFinops({
      periodo: 'ultimos_7_dias',
      geradoEm: '2026-11-29T12:00:00.000Z',
      aviso: 'Valores financeiros são os devolvidos pelo Core.',
      itens: [{
        appCode: 'ERLY', taskType: 'erly_intent_router', totalRequests: 2,
        totalWorkflows: 1, activeProjects: 1, sumTokens: 40,
        weeklyCostBrl: null, mtdCostBrl: null, projectedMonthEndBrl: null,
        p95LatencyMs: 150, retryCount: 1, blockedCount: 2,
      }],
    });
    expect(html).toContain('<caption');
    expect(html).toContain('scope="col"');
    expect(html).toContain('ERLY');
    expect(html).toContain('não informado pelo Core');
    expect(html).toContain('Projeção');
    expect(html).not.toContain('style=');
  });

  it('A4 mostra avaliações por app/task e qualidade não informada', () => {
    const html = renderEvals({
      periodo: { de: '2026-01-01', ate: '2026-01-31' },
      limiteQualidade: 70,
      aviso: 'Qualidade informada pelo Core.',
      itens: [{
        appCode: 'OPENCODE', taskType: 'opencode_code_edit',
        totalRequests: 2, totalErros: 1, totalRetries: 1,
        latenciaP95Ms: 120, qualidadeMedia: null, amostrasQualidade: 0,
        situacao: 'sem_qualidade',
      }],
      execucoes: [{
        executionId: 'exec-1', appCode: 'OPENCODE', taskType: 'opencode_code_edit',
        latencyMs: null, falha: true, attempt: 1, qualityScore: null,
        createdAt: '2026-01-01',
      }],
    });
    expect(html).toContain('<caption');
    expect(html).toContain('scope="col"');
    expect(html).toContain('OPENCODE');
    expect(html).toContain('sem_qualidade');
    expect(html).toContain('não informado pelo Core');
    expect(html).not.toContain('style=');
  });

  it('A5 mostra o teto do tenant e um form sem identificador de empresa', () => {
    const situacao = {
      configurado: false, monthlyBudgetCents: null, alertPct: null,
      onLimitAction: null, custoMtdCentavos: null, usoPct: null,
      atingido: false, aviso: false, degradar: false, custoInformado: false,
    };
    const semTeto = renderLimites({ limite: null, situacao });
    expect(semTeto).toContain('data-form="limite"');
    expect(semTeto).toContain('não informado pelo Core');
    expect(semTeto).not.toContain('tenant_id');
    expect(semTeto).not.toContain('style=');

    const comTeto = renderLimites({
      limite: {
        id: 'l1', tenantId: 't1', monthlyBudgetCents: 10_000, alertPct: 80,
        onLimitAction: 'degrade_to_economy',
        createdAt: '2026-01-01', updatedAt: '2026-01-01',
      },
      situacao: {
        ...situacao, configurado: true, monthlyBudgetCents: 10_000, alertPct: 80,
        onLimitAction: 'degrade_to_economy', custoMtdCentavos: 12_000, usoPct: 120,
        atingido: true, aviso: true, degradar: true, custoInformado: true,
      },
    });
    expect(comTeto).toContain('teto atingido');
    expect(comTeto).toContain('Degradar para economia');
    expect(comTeto).not.toContain('style=');
  });
});
