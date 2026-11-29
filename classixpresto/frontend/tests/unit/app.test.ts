// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import type { ClienteClassixpresto } from '../../src/api/classixpresto.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import type { PreferenciaVisual } from '../../src/types.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import { criarApp } from '../../src/ui/app.js';

const despesa = {
  id: 'd-1', description: 'Despesa', amountCents: 1500, currency: 'BRL',
  category: 'transporte', costCenter: 'CC-1',
  spentAt: '2026-11-26T12:00:00.000Z', receiptKey: 'recibo-1',
  status: 'draft', requiredApprover: null,
};

const politica = {
  id: 'p-1', category: 'transporte', costCenter: 'CC-1',
  maxAutoApproveCents: 1000, firstApprover: 'gestor',
  secondApprover: 'diretor', secondThresholdCents: 10000,
  recipientEmail: 'gestor@exemplo.com',
};

const adiantamento = {
  id: 'a-1', collaboratorKey: 'ana', amountCents: 50000,
  currency: 'BRL', balanceCents: 50000,
};

const fechamento = {
  id: 'f-1', period: '2026-11', closesAt: '2026-11-30T23:59:00.000Z',
  status: 'open',
};

const lote = {
  id: 'l-1', period: '2026-11', totalCents: 1500, count: 1,
  lines: [{ expenseId: 'd-1' }], createdAt: '2026-11-26T12:00:00.000Z',
};

function clienteFalso() {
  return {
    saude: vi.fn(async () => ({ status: 'ok', app: 'APLICOM_CLASSIXPRESTO' })),
    listarPoliticas: vi.fn(async () => [politica]),
    criarPolitica: vi.fn(async () => politica),
    listarDespesas: vi.fn(async () => [despesa]),
    criarDespesa: vi.fn(async () => despesa),
    buscarDespesa: vi.fn(async () => despesa),
    submeterDespesa: vi.fn(async () => ({
      ...despesa, status: 'approved', requiredApprover: null,
    })),
    aprovarDespesa: vi.fn(async () => ({
      id: 'd-1', status: 'approved', actor: 'gestor', parecer: 'Ok',
      execution_id: 'exec-1', trace_id: 'rastro-1',
    })),
    rejeitarDespesa: vi.fn(async () => ({
      id: 'd-1', status: 'rejected', actor: 'gestor', parecer: 'Não',
      execution_id: 'exec-2', trace_id: 'rastro-2',
    })),
    processarDocumento: vi.fn(async () => ({ bloqueado: false })),
    reembolsar: vi.fn(async () => ({ bloqueado: false })),
    listarAdiantamentos: vi.fn(async () => [adiantamento]),
    criarAdiantamento: vi.fn(async () => adiantamento),
    baixarAdiantamento: vi.fn(async () => ({ ok: true })),
    listarFechamentos: vi.fn(async () => [fechamento]),
    criarFechamento: vi.fn(async () => fechamento),
    fecharPeriodo: vi.fn(async () => ({ ...fechamento, status: 'closed' })),
    reabrirPeriodo: vi.fn(async () => ({ ...fechamento, status: 'reopened' })),
    gerarLote: vi.fn(async () => lote),
    listarLotes: vi.fn(async () => [lote]),
    listarEventos: vi.fn(async () => [
      { type: 'approve', actor: 'gestor', createdAt: '2026-11-26T12:00:00.000Z' },
      { type: 'email.send', actor: 'gestor', createdAt: '2026-11-26T12:00:00.000Z' },
    ]),
    visualPreferences: vi.fn(async (): Promise<PreferenciaVisual> => ({
      ambiente: null, modo: 'claro', origem: 'padrao', escopoEscrita: 'usuario',
    })),
    salvarVisualPreferences: vi.fn(async (dados: {
      ambiente: string | null; modo: 'claro' | 'escuro';
    }) => ({
      ...dados, origem: 'usuario' as const, escopoEscrita: 'usuario' as const,
    })),
  };
}

function preencher(formulario: HTMLFormElement, valores: Record<string, string>): void {
  for (const [nome, valor] of Object.entries(valores)) {
    const campo = formulario.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      `[name="${nome}"]`,
    );
    if (!campo) throw new Error(`Campo ${nome} não encontrado.`);
    campo.value = valor;
  }
}

function enviar(formulario: HTMLFormElement): void {
  formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

function navegar(root: HTMLElement, secao: string): void {
  const botao = [...root.querySelectorAll<HTMLElement>('[data-action="nav"]')]
    .find((elemento) => elemento.dataset.secao === secao);
  if (!botao) throw new Error(`Seção ${secao} não encontrada.`);
  botao.click();
}

function preencherEEnviar(
  root: HTMLElement,
  acao: string,
  valores: Record<string, string>,
  id?: string,
): void {
  const formulario = [...root.querySelectorAll<HTMLFormElement>(`form[data-action="${acao}"]`)]
    .find((elemento) => !id || elemento.dataset.id === id);
  if (!formulario) throw new Error(`Formulário ${acao} não encontrado.`);
  preencher(formulario, valores);
  enviar(formulario);
}

function clicar(root: HTMLElement, acao: string, id?: string): void {
  const botao = [...root.querySelectorAll<HTMLElement>(`[data-action="${acao}"]`)]
    .find((elemento) => !id || elemento.dataset.id === id);
  if (!botao) throw new Error(`Ação ${acao} não encontrada.`);
  botao.click();
}

function entrar(
  root: HTMLElement,
  cliente: ReturnType<typeof clienteFalso>,
  coreAuth?: CoreAuth,
): void {
  criarApp(root, {
    coreAuth: coreAuth ?? {
      entrar: vi.fn(async () => ({ token: 'token-cheio', mfaRequerido: false })),
      verificarMfa: vi.fn(async () => 'token-cheio'),
      sair: vi.fn(async () => undefined),
    } as unknown as CoreAuth,
    armazenamento: armazenamentoMemoria(),
    clienteFactory: () => cliente as unknown as ClienteClassixpresto,
    configuracao: {
      coreUrl: 'http://core', classixprestoUrl: 'http://classixpresto',
    },
  }).iniciar();

  preencherEEnviar(root, 'login', {
    email: 'usuario@empresa.com', password: 'senha-teste', tenantId: 'tenant-1',
  });
}

describe('aplicação no navegador', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  it('entra, mantém aviso permanente e mostra os contadores', async () => {
    const root = document.getElementById('app')!;
    entrar(root, clienteFalso());

    await vi.waitFor(() => expect(root.textContent).toContain('Despesas registradas'));
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('fiscal.document_process');
    expect(root.textContent).toContain('payment.refund');
    expect(root.textContent).toContain('Nenhum documento foi validado');
    expect(root.textContent).toContain('nenhum reembolso foi realizado');
    expect(root.textContent).toContain('Aprovações pendentes');
    expect(root.textContent).toContain('Adiantamentos ativos');
    expect(root.textContent).toContain('Lotes contábeis');
  });

  it('conclui o segundo fator antes de mostrar o painel', async () => {
    const root = document.getElementById('app')!;
    const verificarMfa = vi.fn(async () => 'token-cheio');
    entrar(root, clienteFalso(), {
      entrar: vi.fn(async () => ({ token: 'token-pendente', mfaRequerido: true })),
      verificarMfa,
      sair: vi.fn(async () => undefined),
    } as unknown as CoreAuth);

    await vi.waitFor(() => expect(root.textContent).toContain('Verificação em duas etapas'));
    expect(root.textContent).toContain('A HOMOLOGAR');
    preencherEEnviar(root, 'mfa', { code: '123456' });
    await vi.waitFor(() => expect(root.textContent).toContain('Despesas registradas'));
    expect(verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
  });

  it('cadastra política, registra despesa e submete com alçada automática', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Despesas registradas'));

    navegar(root, 'politicas-despesas');
    await vi.waitFor(() => expect(root.textContent).toContain('Nova política de alçada'));
    preencherEEnviar(root, 'criar-politica', {
      category: 'transporte', costCenter: 'CC-1', maxAutoApproveCents: '10,00',
      firstApprover: 'gestor', secondApprover: 'diretor',
      secondThresholdCents: '100,00', recipientEmail: 'gestor@exemplo.com',
    });
    await vi.waitFor(() => expect(cliente.criarPolitica).toHaveBeenCalledWith({
      category: 'transporte', costCenter: 'CC-1', maxAutoApproveCents: 1000,
      firstApprover: 'gestor', secondApprover: 'diretor',
      secondThresholdCents: 10000, recipientEmail: 'gestor@exemplo.com',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Política de alçada cadastrada'));
    expect(root.textContent).toContain('email.send');

    preencherEEnviar(root, 'criar-despesa', {
      description: 'Despesa', amountCents: '15,00', currency: 'BRL',
      category: 'transporte', costCenter: 'CC-1',
      spentAt: '2026-11-26T12:00', receiptKey: 'recibo-1', advanceId: '',
    });
    await vi.waitFor(() => expect(cliente.criarDespesa).toHaveBeenCalledWith({
      description: 'Despesa', amountCents: 1500, currency: 'BRL',
      category: 'transporte', costCenter: 'CC-1',
      spentAt: '2026-11-26T12:00', receiptKey: 'recibo-1',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Despesa registrada como rascunho'));

    preencherEEnviar(root, 'submeter-despesa', { actor: 'gestor' }, 'd-1');
    await vi.waitFor(() => expect(cliente.submeterDespesa).toHaveBeenCalledWith('d-1', {
      actor: 'gestor',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain(
      'aprovada automaticamente pela política de alçada',
    ));
    expect(root.textContent).toContain('nenhum reembolso foi realizado');
  });

  it('aprova e rejeita com notificação por email.send, sem documento ou reembolso', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Despesas registradas'));
    navegar(root, 'politicas-despesas');
    await vi.waitFor(() => expect(root.textContent).toContain('Nova política de alçada'));

    preencherEEnviar(root, 'aprovar-despesa', {
      actor: 'gestor', parecer: 'Ok',
    }, 'd-1');
    await vi.waitFor(() => expect(cliente.aprovarDespesa).toHaveBeenCalledWith('d-1', {
      actor: 'gestor', parecer: 'Ok',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Notificação registrada por email.send (demo determinística do Core)',
    ));
    expect(root.textContent).toContain('Execução: exec-1');
    expect(root.textContent).toContain('Nenhum documento foi validado');

    preencherEEnviar(root, 'rejeitar-despesa', {
      actor: 'gestor', parecer: 'Não',
    }, 'd-1');
    await vi.waitFor(() => expect(cliente.rejeitarDespesa).toHaveBeenCalledWith('d-1', {
      actor: 'gestor', parecer: 'Não',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Despesa rejeitada por gestor'));
    expect(root.textContent).toContain('nenhum reembolso foi realizado');
  });

  it('mostra bloqueio seguro de fiscal.document_process e payment.refund', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.processarDocumento.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'erro bruto do fornecedor',
      retryable: false,
      trace_id: 'rastro-403',
    }, 403));
    cliente.reembolsar.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'erro bruto do fornecedor',
      retryable: false,
      trace_id: 'rastro-403',
    }, 403));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Despesas registradas'));
    navegar(root, 'politicas-despesas');
    await vi.waitFor(() => expect(root.textContent).toContain('Nova política de alçada'));

    preencherEEnviar(root, 'processar-documento', {}, 'd-1');
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade fiscal.document_process ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('erro bruto do fornecedor');
    expect(root.textContent).toContain('Nenhum documento foi validado');

    preencherEEnviar(root, 'reembolsar', {}, 'd-1');
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade payment.refund ainda não está publicada',
    ));
    expect(root.textContent).toContain('Nenhum reembolso foi realizado');
  });

  it('registra adiantamento, baixa, fechamento, exceção e lote contábil', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Despesas registradas'));

    navegar(root, 'adiantamentos-fechamento');
    await vi.waitFor(() => expect(root.textContent).toContain('Saldos por colaborador'));
    preencherEEnviar(root, 'criar-adiantamento', {
      collaboratorKey: 'ana', amountCents: '500,00', currency: 'BRL',
    });
    await vi.waitFor(() => expect(cliente.criarAdiantamento).toHaveBeenCalledWith({
      collaboratorKey: 'ana', amountCents: 50000, currency: 'BRL',
    }));
    preencherEEnviar(root, 'baixar-adiantamento', {
      advanceId: 'a-1', despesaId: 'd-1', actor: 'gestor',
    });
    await vi.waitFor(() => expect(cliente.baixarAdiantamento).toHaveBeenCalledWith('d-1', {
      advanceId: 'a-1', actor: 'gestor',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Baixa registrada'));

    preencherEEnviar(root, 'fechar-periodo', { actor: 'gestor' }, 'f-1');
    await vi.waitFor(() => expect(cliente.fecharPeriodo).toHaveBeenCalledWith('f-1', {
      actor: 'gestor',
    }));
    preencherEEnviar(root, 'reabrir-periodo', {
      actor: 'gestor', justification: 'Ajuste autorizado',
    }, 'f-1');
    await vi.waitFor(() => expect(cliente.reabrirPeriodo).toHaveBeenCalledWith('f-1', {
      actor: 'gestor', justification: 'Ajuste autorizado',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Período reaberto como exceção',
    ));

    navegar(root, 'exportacao');
    await vi.waitFor(() => expect(root.textContent).toContain('Lotes agregados'));
    preencherEEnviar(root, 'gerar-lote', { period: '2026-11' });
    await vi.waitFor(() => expect(cliente.gerarLote).toHaveBeenCalledWith({
      period: '2026-11',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Nenhum dado de outro tenant foi exposto',
    ));
    expect(root.textContent).toContain('nenhum reembolso foi realizado');
  });

  it('mostra auditoria da despesa e homologação sem credencial', async () => {
    const root = document.getElementById('app')!;
    entrar(root, clienteFalso());
    await vi.waitFor(() => expect(root.textContent).toContain('Despesas registradas'));
    navegar(root, 'politicas-despesas');
    await vi.waitFor(() => expect(root.textContent).toContain('Nova política de alçada'));
    clicar(root, 'selecionar-despesa', 'd-1');
    await vi.waitFor(() => expect(root.textContent).toContain('Auditoria da despesa'));
    expect(root.textContent).toContain('approve');

    navegar(root, 'homologacao');
    await vi.waitFor(() => expect(root.textContent).toContain('Situação das capacidades'));
    expect(root.textContent).toContain('Executável — demo determinística');
    expect(root.textContent).toContain('fiscal.document_process');
    expect(root.textContent).toContain('payment.refund');
    expect(root.textContent).not.toMatch(/fiscalToken|bankToken|apiKey|cardNumber/i);
  });

  it('mostra erro da API sem interromper a aplicação', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.listarDespesas.mockRejectedValueOnce(new Error('falha de rede'));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Não foi possível concluir'));
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('Despesas registradas');
  });

  it('aplica e restaura o ambiente do COLOR STUDIO sem CSS local', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.visualPreferences.mockResolvedValueOnce({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
      origem: 'usuario', escopoEscrita: 'usuario',
    });
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Despesas registradas'));

    const casca = root.firstElementChild!;
    expect(casca.getAttribute('data-apc-ambiente')).toBe('APC-COLOR-023');
    expect(casca.getAttribute('data-apc-modo')).toBe('escuro');

    preencherEEnviar(root, 'visual', { ambiente: 'APC-COLOR-007', modo: 'claro' });
    await vi.waitFor(() => expect(cliente.salvarVisualPreferences).toHaveBeenCalledWith({
      ambiente: 'APC-COLOR-007', modo: 'claro',
    }));
    await vi.waitFor(() => expect(root.firstElementChild!.getAttribute('data-apc-ambiente'))
      .toBe('APC-COLOR-007'));

    preencherEEnviar(root, 'visual', { ambiente: '', modo: 'claro' });
    await vi.waitFor(() => expect(root.textContent).toContain('Padrão oficial restaurado.'));
    expect(root.firstElementChild!.hasAttribute('data-apc-ambiente')).toBe(false);
  });

  it('P2: traduz erro de regra de negócio sem código técnico ou rastro', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.submeterDespesa.mockRejectedValueOnce(new ApiError({
      code: 'PERIOD_CLOSED',
      message: 'detalhe interno: period=2026-11',
      retryable: false,
      trace_id: 'rastro-403',
    }, 400));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Despesas registradas'));
    navegar(root, 'politicas-despesas');
    await vi.waitFor(() => expect(root.textContent).toContain('Nova política de alçada'));

    preencherEEnviar(root, 'submeter-despesa', { actor: 'gestor' }, 'd-1');

    await vi.waitFor(() => expect(root.textContent).toContain(
      'O período já foi encerrado. Nada foi alterado.',
    ));
    expect(root.textContent).not.toContain('detalhe interno');
    expect(root.textContent).not.toContain('rastro-403');
  });
});
