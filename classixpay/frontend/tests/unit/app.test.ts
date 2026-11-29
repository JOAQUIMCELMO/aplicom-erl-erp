// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import type { ClienteClassixpay } from '../../src/api/classixpay.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import type { PreferenciaVisual } from '../../src/types.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import { criarApp } from '../../src/ui/app.js';

const cobranca = {
  id: 'c-1',
  orderReference: 'pedido-1',
  idempotencyKey: 'idem-1',
  amountCents: 12000,
  currency: 'BRL',
  dueDate: '2026-12-01',
  customerEmail: 'cliente@exemplo.com',
  status: 'pending_homologacao',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function clienteFalso() {
  return {
    saude: vi.fn(async () => ({ status: 'ok', app: 'APLICOM_CLASSIXPAY' })),
    listarCobrancas: vi.fn(async () => [cobranca]),
    criarCobranca: vi.fn(async () => cobranca),
    buscarCobranca: vi.fn(async () => cobranca),
    autorizarCobranca: vi.fn(async () => cobranca),
    notificarCobranca: vi.fn(async () => ({
      execution_id: 'exec-1', trace_id: 'rastro-1', enviado: true,
    })),
    listarAssinaturas: vi.fn(async () => [{
      id: 'a-1', name: 'Mensal', amountCents: 9900, currency: 'BRL',
      cycle: 'monthly', status: 'active',
      events: [{ type: 'create', actor: 'gestor' }],
    }]),
    criarAssinatura: vi.fn(async () => ({
      id: 'a-1', name: 'Mensal', amountCents: 9900, currency: 'BRL',
      cycle: 'monthly' as const,
    })),
    pausarAssinatura: vi.fn(async () => ({
      id: 'a-1', name: 'Mensal', amountCents: 9900, currency: 'BRL',
      cycle: 'monthly' as const, status: 'paused',
      events: [{ type: 'pause', actor: 'gestor' }],
    })),
    cancelarAssinatura: vi.fn(async () => ({
      id: 'a-1', name: 'Mensal', amountCents: 9900, currency: 'BRL',
      cycle: 'monthly' as const, status: 'cancelled',
    })),
    renovarAssinatura: vi.fn(async () => ({
      id: 'a-1', name: 'Mensal', amountCents: 9900, currency: 'BRL',
      cycle: 'monthly' as const, status: 'active',
    })),
    listarReembolsos: vi.fn(async () => [{
      id: 'r-1', chargeId: 'c-1', amountCents: 1000,
      actor: 'gestor', reason: 'pedido', status: 'pending_homologacao',
    }]),
    criarReembolso: vi.fn(async () => ({
      id: 'r-1', chargeId: 'c-1', amountCents: 1000,
      actor: 'gestor', reason: 'pedido',
    })),
    autorizarReembolso: vi.fn(async () => ({
      id: 'r-1', chargeId: 'c-1', amountCents: 1000,
      actor: 'gestor', reason: 'pedido',
    })),
    criarExtrato: vi.fn(async () => ({
      chargeId: 'c-1', externalId: 'ext-1', amountCents: 9900,
      currency: 'BRL', occurredAt: '2026-12-01',
    })),
    executarConciliacao: vi.fn(async () => ({ analisados: 2, divergencias: 1 })),
    listarRevisoes: vi.fn(async () => [{
      chargeId: 'c-1', externalId: 'ext-1', differenceCents: 200,
      status: 'divergente',
    }]),
    listarDisputas: vi.fn(async () => [{
      id: 'd-1', chargeId: 'c-1', reason: 'contestação', evidence: 'doc',
      responsible: 'gestor', deadline: '2026-12-10',
    }]),
    criarDisputa: vi.fn(async () => ({
      id: 'd-1', chargeId: 'c-1', reason: 'contestação', evidence: 'doc',
      responsible: 'gestor', deadline: '2026-12-10',
    })),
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
    clienteFactory: () => cliente as unknown as ClienteClassixpay,
    configuracao: { coreUrl: 'http://core', classixpayUrl: 'http://classixpay' },
  }).iniciar();

  const login = root.querySelector<HTMLFormElement>('form[data-action="login"]')!;
  preencher(login, {
    email: 'usuario@empresa.com', password: 'senha-teste', tenantId: 'tenant-1',
  });
  enviar(login);
}

describe('aplicação no navegador', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  it('entra, mantém aviso visível e registra cobrança pendente de homologação', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);

    await vi.waitFor(() => expect(root.textContent).toContain('Cobranças registradas'));
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('Nenhum pagamento é confirmado');

    navegar(root, 'cobrancas');
    await vi.waitFor(() => expect(root.textContent).toContain('Nova cobrança'));
    const formulario = root.querySelector<HTMLFormElement>('form[data-action="criar-cobranca"]')!;
    preencher(formulario, {
      orderReference: 'pedido-2', amountCents: '12000', currency: 'BRL',
      dueDate: '2026-12-01', customerEmail: 'cliente@exemplo.com',
    });
    enviar(formulario);
    await vi.waitFor(() => expect(cliente.criarCobranca).toHaveBeenCalledWith({
      orderReference: 'pedido-2', amountCents: 12000, currency: 'BRL',
      dueDate: '2026-12-01', customerEmail: 'cliente@exemplo.com',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Cobrança registrada como pendente de homologação. Nenhum pagamento foi confirmado.',
    ));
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
    const mfa = root.querySelector<HTMLFormElement>('form[data-action="mfa"]')!;
    preencher(mfa, { code: '123456' });
    enviar(mfa);
    await vi.waitFor(() => expect(root.textContent).toContain('Cobranças registradas'));
    expect(verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
  });

  it('mostra bloqueio seguro na autorização e executa aviso por e-mail', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.autorizarCobranca.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'erro bruto do fornecedor',
      retryable: false,
      trace_id: 'rastro-403',
    }, 403));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Cobranças registradas'));

    navegar(root, 'cobrancas');
    await vi.waitFor(() => expect(root.querySelector('[data-action="autorizar-cobranca"]')).not.toBeNull());
    clicar(root, 'autorizar-cobranca', 'c-1');
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade payment.charge ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('erro bruto do fornecedor');
    expect(cliente.autorizarCobranca).toHaveBeenCalledWith('c-1');

    const notificar = root.querySelector<HTMLFormElement>('form[data-action="notificar-cobranca"]')!;
    preencher(notificar, { message: 'Aviso de vencimento' });
    enviar(notificar);
    await vi.waitFor(() => expect(cliente.notificarCobranca).toHaveBeenCalledWith('c-1', {
      message: 'Aviso de vencimento',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Execução: exec-1'));
    expect(root.textContent).toContain('demo determinística do Core');
  });

  it('cria assinatura, registra eventos e aplica pausa, cancelamento e renovação', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Cobranças registradas'));

    navegar(root, 'assinaturas');
    await vi.waitFor(() => expect(root.textContent).toContain('Nova assinatura'));
    const formulario = root.querySelector<HTMLFormElement>('form[data-action="criar-assinatura"]')!;
    preencher(formulario, {
      name: 'Semanal', amountCents: '500', currency: 'BRL', cycle: 'weekly',
    });
    enviar(formulario);
    await vi.waitFor(() => expect(cliente.criarAssinatura).toHaveBeenCalledWith({
      name: 'Semanal', amountCents: 500, currency: 'BRL', cycle: 'weekly',
    }));

    const pausar = root.querySelector<HTMLFormElement>('form[data-action="pausar-assinatura"]')!;
    preencher(pausar, { actor: 'gestor' });
    enviar(pausar);
    await vi.waitFor(() => expect(cliente.pausarAssinatura).toHaveBeenCalledWith('a-1', {
      actor: 'gestor',
    }));

    const cancelar = root.querySelector<HTMLFormElement>('form[data-action="cancelar-assinatura"]')!;
    preencher(cancelar, { actor: 'gestor' });
    enviar(cancelar);
    await vi.waitFor(() => expect(cliente.cancelarAssinatura).toHaveBeenCalledWith('a-1', {
      actor: 'gestor',
    }));

    const renovar = root.querySelector<HTMLFormElement>('form[data-action="renovar-assinatura"]')!;
    preencher(renovar, { actor: 'gestor' });
    enviar(renovar);
    await vi.waitFor(() => expect(cliente.renovarAssinatura).toHaveBeenCalledWith('a-1', {
      actor: 'gestor',
    }));
    expect(root.textContent).toContain('gestor');
  });

  it('valida valor de reembolso localmente e mostra bloqueio de estorno', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.autorizarReembolso.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'erro bruto do fornecedor',
      retryable: false,
      trace_id: 'rastro-403',
    }, 403));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Cobranças registradas'));

    navegar(root, 'reembolsos');
    await vi.waitFor(() => expect(root.textContent).toContain('Novo reembolso'));
    const formulario = root.querySelector<HTMLFormElement>('form[data-action="criar-reembolso"]')!;
    preencher(formulario, {
      chargeId: 'c-1', amountCents: '20000', actor: 'gestor', reason: 'pedido',
    });
    enviar(formulario);
    await vi.waitFor(() => expect(root.textContent).toContain('Nenhuma solicitação foi enviada'));
    expect(cliente.criarReembolso).not.toHaveBeenCalled();

    // A mensagem de erro redesenha a tela: o formulário precisa ser consultado de novo.
    const formularioValido = root.querySelector<HTMLFormElement>('form[data-action="criar-reembolso"]')!;
    preencher(formularioValido, {
      chargeId: 'c-1', amountCents: '5000', actor: 'gestor', reason: 'pedido',
    });
    enviar(formularioValido);
    await vi.waitFor(() => expect(cliente.criarReembolso).toHaveBeenCalledWith({
      chargeId: 'c-1', amountCents: 5000, actor: 'gestor', reason: 'pedido',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Nenhum estorno foi executado'));

    clicar(root, 'autorizar-reembolso', 'r-1');
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade payment.refund ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('erro bruto do fornecedor');
  });

  it('cadastra extrato divergente, concilia e registra disputa', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Cobranças registradas'));

    navegar(root, 'conciliacao');
    await vi.waitFor(() => expect(root.textContent).toContain('Novo extrato'));
    const extrato = root.querySelector<HTMLFormElement>('form[data-action="criar-extrato"]')!;
    preencher(extrato, {
      chargeId: 'c-1', externalId: 'ext-1', amountCents: '9900',
      currency: 'BRL', occurredAt: '2026-12-01',
    });
    enviar(extrato);
    await vi.waitFor(() => expect(cliente.criarExtrato).toHaveBeenCalledWith({
      chargeId: 'c-1', externalId: 'ext-1', amountCents: 9900,
      currency: 'BRL', occurredAt: '2026-12-01',
    }));

    enviar(root.querySelector<HTMLFormElement>('form[data-action="executar-conciliacao"]')!);
    await vi.waitFor(() => expect(root.textContent).toContain(
      '2 analisado(s), 1 divergência(s)',
    ));
    expect(root.textContent).toContain('ext-1');

    navegar(root, 'disputas');
    await vi.waitFor(() => expect(root.textContent).toContain('Registrar contestação'));
    const disputa = root.querySelector<HTMLFormElement>('form[data-action="criar-disputa"]')!;
    preencher(disputa, {
      chargeId: 'c-1', reason: 'contestação', evidence: 'documento',
      responsible: 'gestor', deadline: '2026-12-10',
    });
    enviar(disputa);
    await vi.waitFor(() => expect(cliente.criarDisputa).toHaveBeenCalledWith({
      chargeId: 'c-1', reason: 'contestação', evidence: 'documento',
      responsible: 'gestor', deadline: '2026-12-10',
    }));
  });

  it('mostra erro da API sem interromper a aplicação', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.listarAssinaturas.mockRejectedValueOnce(new Error('falha de rede'));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Não foi possível concluir'));
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('Cobranças registradas');
  });

  it('aplica e restaura o ambiente do COLOR STUDIO sem CSS local', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.visualPreferences.mockResolvedValueOnce({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
      origem: 'usuario', escopoEscrita: 'usuario',
    });
    entrar(root, cliente);

    await vi.waitFor(() => expect(root.textContent).toContain('Cobranças registradas'));
    expect(root.textContent).toContain('A HOMOLOGAR');
    const casca = root.firstElementChild!;
    expect(casca.getAttribute('data-apc-ambiente')).toBe('APC-COLOR-023');
    expect(casca.getAttribute('data-apc-modo')).toBe('escuro');

    const seletor = root.querySelector<HTMLFormElement>('form[data-action="visual"]')!;
    preencher(seletor, { ambiente: 'APC-COLOR-007', modo: 'claro' });
    enviar(seletor);
    await vi.waitFor(() => expect(cliente.salvarVisualPreferences).toHaveBeenCalledWith({
      ambiente: 'APC-COLOR-007', modo: 'claro',
    }));
    await vi.waitFor(() => expect(root.firstElementChild!.getAttribute('data-apc-ambiente'))
      .toBe('APC-COLOR-007'));

    const restaurar = root.querySelector<HTMLFormElement>('form[data-action="visual"]')!;
    preencher(restaurar, { ambiente: '', modo: 'claro' });
    enviar(restaurar);
    await vi.waitFor(() => expect(root.textContent).toContain('Padrão oficial restaurado.'));
    expect(root.firstElementChild!.hasAttribute('data-apc-ambiente')).toBe(false);
    expect(root.textContent).toContain('A HOMOLOGAR');
  });
});
