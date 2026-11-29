// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import type { ClienteOficina } from '../../src/api/oficina.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import type { PreferenciaVisual } from '../../src/types.js';
import { criarApp } from '../../src/ui/app.js';

const veiculo = {
  id: '11111111-1111-1111-1111-111111111111',
  plate: 'ABC1C34', make: 'Marca', model: 'Modelo',
  customerName: 'Cliente', customerEmail: 'cliente@exemplo.com',
};

const ordem = {
  id: '22222222-2222-2222-2222-222222222222',
  vehicleId: veiculo.id, plate: 'ABC1C34', diagnostic: 'Revisão',
  entryAt: '2026-01-01T00:00:00.000Z', status: 'draft',
  budget: {
    id: '33333333-3333-3333-3333-333333333333', totalCents: 10000, status: 'draft',
  },
};

function clienteFalso() {
  return {
    saude: vi.fn(async () => ({ status: 'ok', app: 'APLICOM OFICINA' })),
    listarVeiculos: vi.fn(async () => [veiculo]),
    criarVeiculo: vi.fn(async () => veiculo),
    buscarVeiculo: vi.fn(async () => veiculo),
    listarPlacas: vi.fn(async () => [{
      id: 'p-1', plate: 'ABC1C34', validFrom: '2026-01-01T00:00:00.000Z',
    }]),
    trocarPlaca: vi.fn(async () => ({ ...veiculo })),
    converterPlaca: vi.fn(async () => ({ ...veiculo })),
    consultarDadosPlaca: vi.fn(async () => ({})),
    listarPecas: vi.fn(async () => []),
    criarPeca: vi.fn(async () => ({})),
    listarBoxes: vi.fn(async () => []),
    criarBox: vi.fn(async () => ({})),
    criarOrdem: vi.fn(async () => ordem),
    listarOrdens: vi.fn(async () => [ordem]),
    buscarOrdem: vi.fn(async () => ordem),
    listarItens: vi.fn(async () => []),
    adicionarItem: vi.fn(async () => ({})),
    gerarOrcamento: vi.fn(async () => ordem.budget),
    aprovarOrcamento: vi.fn(async () => ordem.budget),
    listarAgendamentos: vi.fn(async () => []),
    criarAgendamento: vi.fn(async () => ({})),
    iniciarOrdem: vi.fn(async () => ordem),
    listarInspecoes: vi.fn(async () => []),
    adicionarInspecao: vi.fn(async () => ({})),
    concluirOrdem: vi.fn(async () => ({ execution_id: 'exec-1', trace_id: 'rastro-1' })),
    fecharOrdem: vi.fn(async () => ({ ...ordem, status: 'closed' })),
    listarEventos: vi.fn(async () => []),
    emitirDocumentoFiscal: vi.fn(async () => ({})),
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
    clienteFactory: () => cliente as unknown as ClienteOficina,
    configuracao: { coreUrl: 'http://core', oficinaUrl: 'http://oficina' },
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

function clicar(root: HTMLElement, acao: string, id?: string): void {
  const botao = [...root.querySelectorAll<HTMLElement>(`[data-action="${acao}"]`)]
    .find((elemento) => !id || elemento.dataset.id === id);
  if (!botao) throw new Error(`Ação ${acao} não encontrada.`);
  botao.click();
}

function navegar(root: HTMLElement, secao: string): void {
  const botao = [...root.querySelectorAll<HTMLElement>('[data-action="nav"]')]
    .find((elemento) => elemento.dataset.secao === secao);
  if (!botao) throw new Error(`Seção ${secao} não encontrada.`);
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

    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da OFICINA'));
    expect(verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('email.send');
  });

  it('bloqueia vehicle.data_query sem detalhe técnico', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.consultarDadosPlaca.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'erro bruto do fornecedor de placa',
      retryable: false,
      trace_id: 'rastro-403',
    }, 403));
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da OFICINA'));

    navegar(root, 'veiculos');
    await vi.waitFor(() => expect(root.textContent).toContain('Cadastrar veículo'));
    clicar(root, 'selecionar-veiculo', veiculo.id);
    await vi.waitFor(() => expect(root.textContent).toContain('Histórico de vigência'));
    enviarForm(root, 'consultar-placa');

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade vehicle.data_query ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('erro bruto do fornecedor de placa');
    expect(root.textContent).toContain('Nenhum dado de placa, frota ou fornecedor foi consultado');
  });

  it('bloqueia fiscal.document_process sem alterar a ordem', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.emitirDocumentoFiscal.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'detalhe interno do fiscal',
      retryable: false,
      trace_id: 'rastro-403',
    }, 403));
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da OFICINA'));

    navegar(root, 'ordens');
    await vi.waitFor(() => expect(root.textContent).toContain('Abrir ordem de serviço'));
    clicar(root, 'selecionar-ordem', ordem.id);
    await vi.waitFor(() => expect(root.textContent).toContain('Itens da ordem'));
    enviarForm(root, 'emitir-documento');

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade fiscal.document_process ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('detalhe interno do fiscal');
    expect(root.textContent).toContain('Nenhum documento fiscal foi processado');
  });

  it('nunca coloca credencial, upload ou token de provedor no DOM', async () => {
    const root = document.getElementById('app')!;
    await entrar(root, clienteFalso());
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da OFICINA'));
    for (const secao of ['veiculos', 'ordens', 'agenda', 'homologacao']) {
      navegar(root, secao);
      await vi.waitFor(() => expect(root.textContent).toContain('A HOMOLOGAR'));
      expect(root.innerHTML).not.toMatch(
        /fiscalToken|fleetToken|plateToken|bankToken|cardNumber|apiKey|clientSecret/i,
      );
      expect(root.querySelector('input[type="file"]')).toBeNull();
    }
  });

  it('recebe confirmação de email.send com execução e rastro', async () => {
    const root = document.getElementById('app')!;
    await entrar(root, clienteFalso());
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da OFICINA'));
    navegar(root, 'ordens');
    await vi.waitFor(() => expect(root.textContent).toContain('Abrir ordem de serviço'));
    clicar(root, 'selecionar-ordem', ordem.id);
    await vi.waitFor(() => expect(root.textContent).toContain('Itens da ordem'));
    enviarForm(root, 'concluir-ordem');
    await vi.waitFor(() => expect(root.textContent).toContain('Execução: exec-1'));
    expect(root.textContent).toContain('Rastro: rastro-1');
    expect(root.textContent).toContain('email.send');
    expect(root.textContent).not.toContain('documento fiscal processado');
  });

  it('aplica e restaura o ambiente do COLOR STUDIO sem CSS local', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.visualPreferences.mockResolvedValueOnce({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
      origem: 'usuario', escopoEscrita: 'usuario',
    });
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da OFICINA'));

    const casca = root.firstElementChild!;
    expect(casca.getAttribute('data-apc-ambiente')).toBe('APC-COLOR-023');
    expect(casca.getAttribute('data-apc-modo')).toBe('escuro');

    enviarForm(root, 'visual', { ambiente: 'APC-COLOR-007', modo: 'claro' });
    await vi.waitFor(() => expect(cliente.salvarVisualPreferences).toHaveBeenCalledWith({
      ambiente: 'APC-COLOR-007', modo: 'claro',
    }));
    await vi.waitFor(() => expect(root.firstElementChild!.getAttribute('data-apc-ambiente'))
      .toBe('APC-COLOR-007'));

    enviarForm(root, 'visual', { ambiente: '', modo: 'claro' });
    await vi.waitFor(() => expect(root.textContent).toContain('Padrão oficial restaurado.'));
    expect(root.firstElementChild!.hasAttribute('data-apc-ambiente')).toBe(false);
  });

  it('P2: conflito de agenda usa mensagem segura, sem confundir placa duplicada', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.criarAgendamento.mockRejectedValueOnce(new ApiError({
      code: 'SCHEDULE_CONFLICT',
      message: 'sobreposição detectada no provedor interno',
      retryable: false,
      trace_id: 'rastro-403',
    }, 400));
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da OFICINA'));
    navegar(root, 'agenda');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="criar-agendamento"]'),
    ).not.toBeNull());

    enviarForm(root, 'criar-agendamento', {
      serviceOrderId: ordem.id,
      bayId: '33333333-3333-3333-3333-333333333333',
      team: 'Equipe A', startsAt: '2026-01-01T08:00', endsAt: '2026-01-01T09:00',
    });

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Horário indisponível para este box e equipe',
    ));
    expect(root.textContent).not.toContain('sobreposição detectada no provedor interno');
    expect(root.textContent).not.toContain('rastro-403');
    expect(root.textContent).not.toContain('Esta placa já está registrada');
  });
});
