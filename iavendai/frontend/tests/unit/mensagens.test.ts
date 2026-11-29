// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import type { ClienteIavendai } from '../../src/api/iavendai.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import type { PreferenciaVisual } from '../../src/types.js';
import { criarApp } from '../../src/ui/app.js';

const conta = {
  id: '11111111-1111-1111-1111-111111111111',
  code: '1.1.01', name: 'Caixa', type: 'asset', parentId: null,
  active: true, tenantId: 'tenant-1', createdAt: '2026-01-01T00:00:00.000Z',
};

const lancamento = {
  id: '22222222-2222-2222-2222-222222222222',
  entryDate: '2026-01-01T00:00:00.000Z', description: 'Aluguel', status: 'posted',
  periodId: null, totalDebitCents: 10000, totalCreditCents: 10000,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const periodo = {
  id: '33333333-3333-3333-3333-333333333333',
  code: '2026-01', startsAt: '2026-01-01T00:00:00.000Z',
  endsAt: '2026-01-31T23:59:59.000Z', closedAt: null,
  notifications: [{
    executionId: 'exec-1', traceId: 'rastro-1',
    connectorVersion: '1.0.0', idempotencyKey: 'chave-1',
  }],
};

function clienteFalso() {
  return {
    saude: vi.fn(async () => ({ status: 'ok', app: 'APLICOM IAVENDAI' })),
    listarOrganizacoes: vi.fn(async () => []),
    criarOrganizacao: vi.fn(async () => ({})),
    listarCentrosCusto: vi.fn(async () => []),
    criarCentroCusto: vi.fn(async () => ({})),
    listarDepartamentos: vi.fn(async () => []),
    criarDepartamento: vi.fn(async () => ({})),
    listarContas: vi.fn(async () => [conta]),
    buscarConta: vi.fn(async () => conta),
    criarConta: vi.fn(async () => conta),
    listarReclassificacoes: vi.fn(async () => []),
    reclassificarConta: vi.fn(async () => ({})),
    listarLancamentos: vi.fn(async () => [lancamento]),
    buscarLancamento: vi.fn(async () => lancamento),
    criarLancamento: vi.fn(async () => lancamento),
    estornarLancamento: vi.fn(async () => ({ ...lancamento, reversesEntryId: 'outro' })),
    listarItensEstoque: vi.fn(async () => []),
    criarItemEstoque: vi.fn(async () => ({})),
    listarLocaisEstoque: vi.fn(async () => []),
    criarLocalEstoque: vi.fn(async () => ({})),
    listarMovimentacoes: vi.fn(async () => []),
    criarMovimentacao: vi.fn(async () => ({})),
    listarSaldos: vi.fn(async () => []),
    listarLinhasExtrato: vi.fn(async () => []),
    criarLinhaExtrato: vi.fn(async () => ({})),
    listarConciliacoes: vi.fn(async () => []),
    conciliar: vi.fn(async () => ({})),
    revisarConciliacao: vi.fn(async () => ({})),
    listarPeriodos: vi.fn(async () => [periodo]),
    buscarPeriodo: vi.fn(async () => periodo),
    criarPeriodo: vi.fn(async () => periodo),
    fecharPeriodo: vi.fn(async () => periodo),
    relatorioBalanco: vi.fn(async () => ({
      periodId: periodo.id, totalDebitCents: 0, totalCreditCents: 0,
      accounts: [], generatedAt: '2026-01-01T00:00:00.000Z',
    })),
    relatorioResultado: vi.fn(async () => ({
      periodId: periodo.id, revenuesCents: 0, expensesCents: 0, resultCents: 0,
      generatedAt: '2026-01-01T00:00:00.000Z',
    })),
    relatorioFluxo: vi.fn(async () => ({
      periodId: periodo.id, inflowsCents: 0, outflowsCents: 0, netCents: 0,
      generatedAt: '2026-01-01T00:00:00.000Z',
    })),
    visualPreferences: vi.fn(async (): Promise<PreferenciaVisual> => ({
      ambiente: null, modo: 'claro', origem: 'padrao', escopoEscrita: 'usuario',
    })),
    salvarVisualPreferences: vi.fn(async (dados: {
      ambiente: string | null; modo: 'claro' | 'escuro';
    }) => ({
      ...dados, origem: 'usuario' as const, escopoEscrita: 'usuario' as const,
    })),
    emitirDocumento: vi.fn(async () => ({})),
    cobrar: vi.fn(async () => ({})),
  };
}

async function entrar(
  root: HTMLElement,
  cliente: ReturnType<typeof clienteFalso>,
  auth?: CoreAuth,
  mfa = false,
): Promise<void> {
  criarApp(root, {
    coreAuth: auth ?? {
      entrar: vi.fn(async () => ({ token: 'token-cheio', mfaRequerido: mfa })),
      verificarMfa: vi.fn(async () => 'token-cheio'),
      sair: vi.fn(async () => undefined),
    } as unknown as CoreAuth,
    armazenamento: armazenamentoMemoria(),
    clienteFactory: () => cliente as unknown as ClienteIavendai,
    configuracao: { coreUrl: 'http://core', iavendaiUrl: 'http://iavendai' },
  }).iniciar();

  const login = root.querySelector<HTMLFormElement>('form[data-action="login"]')!;
  for (const [nome, valor] of Object.entries({
    email: 'usuario@empresa-a.com', password: 'senha-teste', tenantId: 'tenant-1',
  })) {
    login.querySelector<HTMLInputElement>(`[name="${nome}"]`)!.value = valor;
  }
  login.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  if (mfa) {
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="mfa"]'),
    ).not.toBeNull());
    const formulario = root.querySelector<HTMLFormElement>('form[data-action="mfa"]')!;
    formulario.querySelector<HTMLInputElement>('[name="code"]')!.value = '123456';
    formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }
}

function navegar(root: HTMLElement, secao: string): void {
  const botao = [...root.querySelectorAll<HTMLElement>('[data-action="nav"]')]
    .find((elemento) => elemento.dataset.secao === secao);
  if (!botao) throw new Error(`Seção ${secao} não encontrada.`);
  botao.click();
}

function clicar(root: HTMLElement, acao: string, id?: string): void {
  const botao = [...root.querySelectorAll<HTMLElement>(`[data-action="${acao}"]`)]
    .find((elemento) => !id || elemento.dataset.id === id);
  if (!botao) throw new Error(`Ação ${acao} não encontrada.`);
  botao.click();
}

function enviarForm(
  root: HTMLElement,
  acao: string,
  valores: Record<string, string> = {},
): void {
  const formulario = root.querySelector<HTMLFormElement>(`form[data-action="${acao}"]`);
  if (!formulario) throw new Error(`Formulário ${acao} não encontrado.`);
  for (const [nome, valor] of Object.entries(valores)) {
    const campo = formulario.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      `[name="${nome}"]`,
    );
    if (!campo) throw new Error(`Campo ${nome} não encontrado.`);
    campo.value = valor;
  }
  formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

describe('mensagens seguras e ausência de credenciais no DOM', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  it('entra, conclui MFA e mantém o aviso permanente', async () => {
    const root = document.getElementById('app')!;
    const verificarMfa = vi.fn(async () => 'token-cheio');
    await entrar(root, clienteFalso(), {
      entrar: vi.fn(async () => ({ token: 'token-pendente', mfaRequerido: true })),
      verificarMfa,
      sair: vi.fn(async () => undefined),
    } as unknown as CoreAuth, true);

    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores do IAVENDAI'));
    expect(verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('email.send');
  });

  it('bloqueia fiscal.document_process sem detalhe técnico', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.emitirDocumento.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'erro bruto do fornecedor fiscal',
      details: { capability: 'fiscal.document_process' },
    }, 403));
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores do IAVENDAI'));

    navegar(root, 'contas-lancamentos');
    await vi.waitFor(() => expect(root.textContent).toContain('Lançamento balanceado'));
    clicar(root, 'selecionar-lancamento', lancamento.id);
    await vi.waitFor(() => expect(root.textContent).toContain('Tentar emitir documento'));
    enviarForm(root, 'tentar-emissao');

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade fiscal.document_process ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('erro bruto do fornecedor fiscal');
    expect(root.textContent).toContain('Nenhum documento fiscal foi emitido');
  });

  it('bloqueia payment.charge sem alterar saldo', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.cobrar.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'detalhe interno do banco',
      details: { capability: 'payment.charge' },
    }, 403));
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores do IAVENDAI'));

    navegar(root, 'fechamento');
    await vi.waitFor(() => expect(root.textContent).toContain('Conciliação e revisão'));
    enviarForm(root, 'tentar-cobranca');

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade payment.charge ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('detalhe interno do banco');
    expect(root.textContent).toContain('Nenhuma cobrança foi realizada');
  });

  it('rejeita lançamento desbalanceado antes de chamar o backend', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores do IAVENDAI'));
    navegar(root, 'contas-lancamentos');
    await vi.waitFor(() => expect(root.textContent).toContain('Lançamento balanceado'));

    enviarForm(root, 'criar-lancamento', {
      description: 'Aluguel', accountId1: conta.id, debito1: '100,00',
      accountId2: conta.id, credito2: '90,00',
    });
    await vi.waitFor(() => expect(root.textContent).toContain('Lançamento desbalanceado'));
    expect(cliente.criarLancamento).not.toHaveBeenCalled();
  });

  it('nunca coloca credencial, upload ou endereço de provedor no DOM', async () => {
    const root = document.getElementById('app')!;
    await entrar(root, clienteFalso());
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores do IAVENDAI'));
    for (const secao of [
      'contas-lancamentos', 'inventario', 'fechamento', 'homologacao',
    ]) {
      navegar(root, secao);
      await vi.waitFor(() => expect(root.textContent).toContain('A HOMOLOGAR'));
      expect(root.innerHTML).not.toMatch(
        /fiscalToken|bankToken|plateToken|cardNumber|apiKey|clientSecret|providerUrl/i,
      );
      expect(root.querySelector('input[type="file"]')).toBeNull();
    }
  });

  it('recebe confirmação de email.send com execução e rastro', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores do IAVENDAI'));
    navegar(root, 'fechamento');
    await vi.waitFor(() => expect(
      root.querySelector('[data-action="selecionar-periodo"]'),
    ).not.toBeNull());
    clicar(root, 'selecionar-periodo', periodo.id);
    await vi.waitFor(() => expect(root.textContent).toContain('Fechar período'));
    enviarForm(root, 'fechar-periodo');

    await vi.waitFor(() => expect(root.textContent).toContain('Execução: exec-1'));
    expect(root.textContent).toContain('Rastro: rastro-1');
    expect(root.textContent).toContain('email.send');
    expect(root.textContent).not.toContain('documento fiscal emitido');
  });

  it('revoga a sessão ao sair', async () => {
    const root = document.getElementById('app')!;
    const sair = vi.fn(async () => undefined);
    await entrar(root, clienteFalso(), {
      entrar: vi.fn(async () => ({ token: 'token-cheio', mfaRequerido: false })),
      verificarMfa: vi.fn(async () => 'token-cheio'),
      sair,
    } as unknown as CoreAuth);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores do IAVENDAI'));
    clicar(root, 'logout');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="login"]'),
    ).not.toBeNull());
    expect(sair).toHaveBeenCalledWith('token-cheio');
  });

  it('P2: recusa identificador pai inválido antes de chamar o backend', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores do IAVENDAI'));
    navegar(root, 'contas-lancamentos');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="criar-conta"]'),
    ).not.toBeNull());

    enviarForm(root, 'criar-conta', {
      code: '9.9.99', name: 'Conta inválida', type: 'asset', parentId: 'nao-e-uuid',
    });

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Identificador pai inválido. Informe um UUID existente ou deixe em branco. Nada foi gravado.',
    ));
    expect(cliente.criarConta).not.toHaveBeenCalled();
    expect(root.textContent).not.toContain('IDENTIFICADOR_INVALIDO');
  });
});
