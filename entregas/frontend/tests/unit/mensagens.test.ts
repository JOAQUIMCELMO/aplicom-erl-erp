// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import type { ClienteEntregas } from '../../src/api/entregas.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import { criarApp } from '../../src/ui/app.js';
import type { Entrega, PreferenciaVisual } from '../../src/types.js';

const entrega: Entrega = {
  id: 'entrega-1', deliveryNumber: 'ENT-1', idempotencyKey: 'ent-1234',
  reference: 'PEDIDO-999', zoneId: 'zona-1', deliveryOptionId: 'opcao-1',
  recipientName: 'Ana', address: 'Rua A, 1', cep: '01310-100',
  scheduledFrom: '2026-01-01T10:00:00.000Z',
  scheduledTo: '2026-01-01T12:00:00.000Z', status: 'assigned',
  routeId: null, position: null, createdAt: '2026-01-01T00:00:00.000Z',
  checkpoints: [], proof: null,
  notifications: [{
    executionId: 'exec-1', traceId: 'rastro-1',
    connectorVersion: '1.0.0', idempotencyKey: 'entregas-conclusao-entrega-1',
  }],
};

const concluida: Entrega = {
  ...entrega, status: 'delivered',
  proof: {
    recipientName: 'Ana', note: null, reference: 'REC-1',
    createdAt: '2026-01-01T12:00:00.000Z',
  },
};

function clienteFalso() {
  return {
    saude: vi.fn(async () => ({ status: 'ok', app: 'APLICOM ENTREGAS' })),
    listarZonas: vi.fn(async () => []),
    criarZona: vi.fn(async () => ({})),
    listarOpcoes: vi.fn(async () => []),
    criarOpcao: vi.fn(async () => ({})),
    listarVeiculos: vi.fn(async () => []),
    criarVeiculo: vi.fn(async () => ({})),
    listarEntregadores: vi.fn(async () => []),
    criarEntregador: vi.fn(async () => ({})),
    listarRotas: vi.fn(async () => []),
    criarRota: vi.fn(async () => ({})),
    buscarRota: vi.fn(async () => ({})),
    iniciarRota: vi.fn(async () => ({})),
    cancelarRota: vi.fn(async () => ({})),
    listarEntregas: vi.fn(async () => [entrega]),
    criarEntrega: vi.fn(async () => entrega),
    buscarEntrega: vi.fn(async () => entrega),
    atribuirEntrega: vi.fn(async () => entrega),
    cancelarEntrega: vi.fn(async () => entrega),
    concluirEntrega: vi.fn(async () => ({ ...concluida, replay: false })),
    falharEntrega: vi.fn(async () => entrega),
    relatorioEntregas: vi.fn(async () => ({
      groupBy: 'day' as const, deliveryCount: 0, groups: [],
    })),
    visualPreferences: vi.fn(async (): Promise<PreferenciaVisual> => ({
      ambiente: null, modo: 'claro', origem: 'padrao', escopoEscrita: 'usuario',
    })),
    salvarVisualPreferences: vi.fn(async (dados: {
      ambiente: string | null; modo: 'claro' | 'escuro';
    }) => ({
      ...dados, origem: 'usuario' as const, escopoEscrita: 'usuario' as const,
    })),
    cotarFrete: vi.fn(async () => ({})),
    consultarRastreio: vi.fn(async () => ({})),
  };
}

function authFalsa(mfa = false, sair = vi.fn(async () => undefined)): CoreAuth & {
  sair: ReturnType<typeof vi.fn>;
} {
  return {
    entrar: vi.fn(async () => ({
      token: mfa ? 'token-pendente' : 'token-cheio', mfaRequerido: mfa,
    })),
    verificarMfa: vi.fn(async () => 'token-cheio'),
    sair,
  } as unknown as CoreAuth & { sair: ReturnType<typeof vi.fn> };
}

async function entrar(
  root: HTMLElement,
  cliente: ReturnType<typeof clienteFalso>,
  auth: CoreAuth = authFalsa(),
  mfa = false,
): Promise<void> {
  criarApp(root, {
    coreAuth: auth,
    armazenamento: armazenamentoMemoria(),
    clienteFactory: () => cliente as unknown as ClienteEntregas,
    configuracao: { coreUrl: 'http://core', entregasUrl: 'http://entregas' },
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
    const campo = formulario.querySelector<HTMLInputElement | HTMLSelectElement>(
      `[name="${nome}"]`,
    );
    if (!campo) throw new Error(`Campo ${nome} não encontrado.`);
    campo.value = valor;
  }
  formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

function bloqueio(capacidade: string): ApiError {
  return new ApiError({
    code: 'CAPABILITY_NOT_PUBLISHED',
    message: `detalhe interno de ${capacidade}`,
    details: { capability: capacidade },
  }, 403);
}

async function abrirEntrega(root: HTMLElement): Promise<void> {
  navegar(root, 'entregas');
  await vi.waitFor(() => expect(
    root.querySelector('[data-action="selecionar-entrega"]'),
  ).not.toBeNull());
  clicar(root, 'selecionar-entrega', entrega.id);
  await vi.waitFor(() => expect(
    root.querySelector('form[data-action="concluir-entrega"]'),
  ).not.toBeNull());
}

describe('mensagens seguras e fronteira da APLICOM ENTREGAS', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  it('entra, conclui MFA e mantém o aviso permanente', async () => {
    const root = document.getElementById('app')!;
    const auth = authFalsa(true);
    await entrar(root, clienteFalso(), auth, true);

    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da APLICOM ENTREGAS'));
    expect(auth.verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('shipping.quote');
    expect(root.textContent).toContain('tracking.query');
    expect(root.textContent).toContain('email.send');
  });

  it('bloqueia shipping.quote sem cotação externa nem mudança de estado', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.cotarFrete.mockRejectedValueOnce(bloqueio('shipping.quote'));
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da APLICOM ENTREGAS'));
    await abrirEntrega(root);
    enviarForm(root, 'tentar-cotacao');

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade shipping.quote ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('detalhe interno de shipping.quote');
    expect(root.textContent).toContain('Nenhuma cotação externa foi consultada');
    expect(cliente.criarEntrega).not.toHaveBeenCalled();
  });

  it('bloqueia tracking.query sem rastreio externo', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.consultarRastreio.mockRejectedValueOnce(bloqueio('tracking.query'));
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da APLICOM ENTREGAS'));
    await abrirEntrega(root);
    enviarForm(root, 'tentar-rastreio');

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade tracking.query ainda não está publicada',
    ));
    expect(root.textContent).toContain('Nenhum rastreio externo foi efetuado');
    expect(root.textContent).not.toContain('detalhe interno de tracking.query');
  });

  it('recusa credencial de transportadora antes de concluir a entrega', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da APLICOM ENTREGAS'));
    await abrirEntrega(root);

    const formulario = root.querySelector<HTMLFormElement>(
      'form[data-action="concluir-entrega"]',
    )!;
    for (const [nome, valor] of Object.entries({
      recipientName: 'Ana', reference: 'REC-1', actor: 'entregador',
    })) {
      formulario.querySelector<HTMLInputElement>(`[name="${nome}"]`)!.value = valor;
    }
    const proibido = document.createElement('input');
    proibido.name = 'carrierToken';
    proibido.value = 'token-falso';
    formulario.append(proibido);
    formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    await vi.waitFor(() => expect(root.textContent).toContain(
      'Dados de fornecedor ou pagamento não são aceitos',
    ));
    expect(cliente.concluirEntrega).not.toHaveBeenCalled();
  });

  it('recebe aviso de conclusão com execução e rastro do email.send', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    await entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da APLICOM ENTREGAS'));
    await abrirEntrega(root);
    enviarForm(root, 'concluir-entrega', {
      recipientName: 'Ana', reference: 'REC-1', actor: 'entregador',
    });

    await vi.waitFor(() => expect(root.textContent).toContain('Entrega ENT-1 concluída'));
    expect(root.textContent).toContain('execução exec-1');
    expect(root.textContent).toContain('rastro rastro-1');
    expect(root.textContent).toContain('email.send');
    expect(root.textContent).not.toContain('pagamento confirmado');
  });

  it('nunca mostra credencial no DOM e revoga a sessão ao sair', async () => {
    const root = document.getElementById('app')!;
    const sair = vi.fn(async () => undefined);
    await entrar(root, clienteFalso(), authFalsa(false, sair));
    await vi.waitFor(() => expect(root.textContent).toContain('Indicadores da APLICOM ENTREGAS'));

    for (const secao of [
      'cobertura-frota', 'rotas', 'entregas', 'homologacao',
    ]) {
      navegar(root, secao);
      await vi.waitFor(() => expect(root.textContent).toContain('A HOMOLOGAR'));
      expect(root.innerHTML).not.toMatch(
        /cardNumber|cardToken|clientSecret|apiKey|providerUrl|carrierToken|trackingToken/i,
      );
      expect(root.querySelector('input[type="file"]')).toBeNull();
    }

    clicar(root, 'logout');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="login"]'),
    ).not.toBeNull());
    expect(sair).toHaveBeenCalledWith('token-cheio');
  });
});
