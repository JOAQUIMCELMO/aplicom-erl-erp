import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAidia } from '../../src/api/cliente.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import type { Configuracao } from '../../src/config.js';
import { criarApp } from '../../src/ui/app.js';

const configuracao: Configuracao = {
  coreUrl: 'http://127.0.0.1:3000',
  aidiaUrl: 'http://127.0.0.1:3011',
  appCode: 'APLICOM_AIDIA',
};

function clienteFalso(): ClienteAidia {
  return {
    listarPlanos: vi.fn(async () => [{
      id: 'plano-1', code: 'BASICO', name: 'Básico', description: 'Plano de teste',
      requestLimit: 10, tokenLimit: 100, priceCents: 1000,
      billingPeriod: 'mensal' as const, active: true,
    }]),
    listarModelos: vi.fn(async () => ({
      modelos: [], situacao: 'sem_modelo_homologado', motivo: 'Sem homologação.',
    })),
    obterAssinatura: vi.fn(async () => null),
    listarCotas: vi.fn(async () => []),
    relatorio: vi.fn(async () => ({
      periodo: { de: '2026-01-01T00:00:00.000Z', ate: '2026-02-01T00:00:00.000Z' },
      plano: null,
      totals: {
        requisicoes: 0, tokens: 0,
        custoInternoCentavos: null, cobrancaAlocadaCentavos: null,
      },
      itens: [],
    })),
    finopsSemanal: vi.fn(async () => ({
      periodo: 'ultimos_7_dias' as const,
      itens: [{
        appCode: 'ERLY', taskType: 'erly_intent_router',
        totalRequests: 3, totalWorkflows: 1, activeProjects: 1, sumTokens: 90,
        weeklyCostBrl: 0.5, mtdCostBrl: 0.5, projectedMonthEndBrl: 3,
        p95LatencyMs: 120, retryCount: 0, blockedCount: 0,
      }],
      geradoEm: '2026-11-29T12:00:00.000Z',
      aviso: 'Valores financeiros são os devolvidos pelo Core.',
    })),
    assinar: vi.fn(async () => ({}) as never),
  };
}

function coreFalso(): CoreAuth {
  return {
    login: vi.fn(async () => ({ accessToken: 'token-teste', mfaRequired: false })),
    verificarMfa: vi.fn(async () => 'token-final'),
  };
}

async function ciclo(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('AIDIA frontend — fluxo de tela', () => {
  let root: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = '';
    root = document.createElement('div');
    document.body.append(root);
  });

  it('entra com identidade do Core e exibe catálogo sem segredos', async () => {
    const cliente = clienteFalso();
    criarApp(root, {
      configuracao,
      coreAuth: coreFalso(),
      armazenamento: armazenamentoMemoria(),
      clienteFactory: () => cliente,
    }).iniciar();

    const formulario = root.querySelector('form[data-form="login"]')!;
    (formulario.querySelector('#email') as HTMLInputElement).value = 'usuario@empresa-a.com';
    (formulario.querySelector('#tenant') as HTMLInputElement).value = '11111111-1111-4111-8111-111111111111';
    (formulario.querySelector('#senha') as HTMLInputElement).value = 'senha-teste';
    formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await ciclo();
    await ciclo();

    expect(root.innerHTML).toContain('Catálogo de planos');
    expect(root.innerHTML).toContain('Básico');
    expect(cliente.listarPlanos).toHaveBeenCalled();
    expect(root.innerHTML).not.toMatch(/sk-|client_secret/i);
  });

  it('P6: mostra o erro de login no alerta e move o foco para ele', async () => {
    const falha: CoreAuth = {
      ...coreFalso(),
      login: vi.fn(async () => {
        throw new Error('Senha ou empresa inválidas.');
      }),
    };
    criarApp(root, {
      configuracao,
      coreAuth: falha,
      armazenamento: armazenamentoMemoria(),
      clienteFactory: () => clienteFalso(),
    }).iniciar();

    const formulario = root.querySelector('form[data-form="login"]')!;
    (formulario.querySelector('#email') as HTMLInputElement).focus();
    formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await ciclo();

    const alerta = root.querySelector('[role="alert"]');
    expect(alerta?.textContent).toContain('Senha ou empresa inválidas.');
    expect(document.activeElement).toBe(alerta);
    expect(root.innerHTML).toContain('autocomplete="username"');
  });

  it('oferece assinatura imediata sem chamar provedor', async () => {
    const cliente = clienteFalso();
    const armazenamento = armazenamentoMemoria();
    armazenamento.salvar('token-teste');
    criarApp(root, {
      configuracao,
      coreAuth: coreFalso(),
      armazenamento,
      clienteFactory: () => cliente,
    }).iniciar();
    await ciclo();
    await ciclo();

    (root.querySelector('[data-assinar]') as HTMLElement).click();
    await ciclo();
    await ciclo();

    expect(cliente.assinar).toHaveBeenCalledWith('plano-1', true);
  });

  it('abre o painel de FinOps sem CSS local nem chamada a provedor', async () => {
    const cliente = clienteFalso();
    const armazenamento = armazenamentoMemoria();
    armazenamento.salvar('token-teste');
    criarApp(root, {
      configuracao,
      coreAuth: coreFalso(),
      armazenamento,
      clienteFactory: () => cliente,
    }).iniciar();
    await ciclo();

    (root.querySelector('[data-secao="finops"]') as HTMLElement).click();
    await ciclo();

    expect(cliente.finopsSemanal).toHaveBeenCalled();
    expect(root.innerHTML).toContain('Painel gerencial de FinOps');
    expect(root.innerHTML).toContain('ERLY');
    expect(root.innerHTML).not.toContain('style=');
  });
});
