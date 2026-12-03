// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import type { ClienteConvens } from '../../src/api/convens.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import type { PreferenciaVisual } from '../../src/types.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import { criarApp } from '../../src/ui/app.js';

const contato = {
  id: 'c-1', name: 'Ana', email: 'ana@exemplo.com', phone: '11999999999',
  tipo: 'cliente' as const, origem: 'site', oportunidadeRef: null,
  consentimento: true, anonimizado: false,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const conversa = {
  id: 'v-1', contactId: 'c-1', channel: 'whatsapp' as const, assunto: 'Pedido',
  status: 'aberta', operator: null, createdAt: '2026-01-01T00:00:00.000Z',
};

const item = {
  id: 'i-1', sku: 'SKU-1', name: 'Produto', amountCents: 12000,
  currency: 'BRL', available: true,
};

const pedido = {
  id: 'o-1', conversationId: 'v-1', idempotencyKey: 'idem-1', totalCents: 24000,
  currency: 'BRL', status: 'pending_homologacao', actor: 'gestor',
  items: [{ sku: 'SKU-1', name: 'Produto', quantity: 2, unitAmountCents: 12000 }],
};

function clienteFalso() {
  return {
    saude: vi.fn(async () => ({ status: 'ok', app: 'APLICOM_CONVENS' })),
    listarContatos: vi.fn(async () => [contato]),
    criarContato: vi.fn(async () => contato),
    buscarContato: vi.fn(async () => contato),
    anonimizarContato: vi.fn(async () => ({ ...contato, anonimizado: true })),
    vincularOportunidade: vi.fn(async () => ({
      ...contato, oportunidadeRef: 'opp-1',
    })),
    listarConversas: vi.fn(async () => [
      conversa, { ...conversa, id: 'v-2', status: 'encerrada' },
    ]),
    criarConversa: vi.fn(async () => conversa),
    buscarConversa: vi.fn(async () => conversa),
    atribuirConversa: vi.fn(async () => ({
      ...conversa, operator: 'operador',
    })),
    encerrarConversa: vi.fn(async () => ({ ...conversa, status: 'encerrada' })),
    listarEventosConversa: vi.fn(async () => [
      { type: 'create', actor: 'gestor', createdAt: '2026-01-01T00:00:00.000Z' },
    ]),
    adicionarTag: vi.fn(async () => ({ tag: 'urgente', actor: 'gestor' })),
    listarTags: vi.fn(async () => [{ tag: 'urgente', actor: 'gestor' }]),
    registrarMensagem: vi.fn(async () => ({
      id: 'm-1', conversationId: 'v-1', direction: 'inbound',
      body: 'Recebido', status: 'registrada', createdAt: '2026-01-01T00:00:00.000Z',
    })),
    listarMensagens: vi.fn(async () => [{
      id: 'm-1', conversationId: 'v-1', direction: 'inbound',
      body: 'Recebido', status: 'registrada', createdAt: '2026-01-01T00:00:00.000Z',
    }]),
    enviarWhatsapp: vi.fn(async () => ({ bloqueado: true })),
    notificarEmail: vi.fn(async () => ({
      execution_id: 'exec-1', trace_id: 'rastro-1', enviado: true,
    })),
    listarItensCatalogo: vi.fn(async () => [item]),
    criarItemCatalogo: vi.fn(async () => item),
    alternarDisponibilidade: vi.fn(async () => ({
      ...item, available: false,
    })),
    listarPedidos: vi.fn(async () => [pedido]),
    criarPedido: vi.fn(async () => pedido),
    buscarPedido: vi.fn(async () => pedido),
    cobrarPedido: vi.fn(async () => ({ bloqueado: true })),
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
    if (campo instanceof HTMLInputElement && campo.type === 'checkbox') {
      campo.checked = valor === 'true' || valor === 'on';
    }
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
    clienteFactory: () => cliente as unknown as ClienteConvens,
    configuracao: { coreUrl: 'http://core', convensUrl: 'http://convens' },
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

    await vi.waitFor(() => expect(root.textContent).toContain('Contatos cadastrados'));
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('whatsapp.send');
    expect(root.textContent).toContain('payment.charge');
    expect(root.textContent).toContain('Nenhuma mensagem externa');
    expect(root.textContent).toContain('Conversas abertas');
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
    await vi.waitFor(() => expect(root.textContent).toContain('Contatos cadastrados'));
    expect(verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
  });

  it('cadastra contato com consentimento, anonimiza e vincula oportunidade declarativa', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Contatos cadastrados'));

    navegar(root, 'contatos');
    await vi.waitFor(() => expect(root.textContent).toContain('Novo contato'));
    preencherEEnviar(root, 'criar-contato', {
      name: 'Ana', email: 'ana@exemplo.com', phone: '11999999999',
      tipo: 'cliente', origem: 'site', consentimento: 'true',
    });
    await vi.waitFor(() => expect(cliente.criarContato).toHaveBeenCalledWith({
      name: 'Ana', email: 'ana@exemplo.com', phone: '11999999999',
      tipo: 'cliente', origem: 'site', consentimento: true,
    }));
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Contato cadastrado com consentimento explícito',
    ));

    preencherEEnviar(root, 'anonimizar-contato', { actor: 'gestor' }, 'c-1');
    await vi.waitFor(() => expect(cliente.anonimizarContato).toHaveBeenCalledWith('c-1', {
      actor: 'gestor',
    }));

    preencherEEnviar(root, 'vincular-oportunidade', {
      oportunidadeRef: 'opp-1', actor: 'gestor',
    }, 'c-1');
    await vi.waitFor(() => expect(cliente.vincularOportunidade).toHaveBeenCalledWith('c-1', {
      oportunidadeRef: 'opp-1', actor: 'gestor',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Nenhuma chamada ao RCAFácil'));
  });

  it('abre conversa, registra eventos e mostra bloqueio seguro do WhatsApp', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.enviarWhatsapp.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'erro bruto do fornecedor',
      retryable: false,
      trace_id: 'rastro-403',
    }, 403));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Contatos cadastrados'));

    navegar(root, 'conversas');
    await vi.waitFor(() => expect(root.textContent).toContain('Nova conversa'));
    preencherEEnviar(root, 'criar-conversa', {
      contactId: 'c-1', channel: 'whatsapp', assunto: 'Pedido',
    });
    await vi.waitFor(() => expect(cliente.criarConversa).toHaveBeenCalledWith({
      contactId: 'c-1', channel: 'whatsapp', assunto: 'Pedido',
    }));

    clicar(root, 'abrir-conversa', 'v-1');
    await vi.waitFor(() => expect(root.textContent).toContain('Eventos'));
    expect(root.textContent).toContain('urgente');
    expect(root.textContent).toContain('Recebido');

    preencherEEnviar(root, 'atribuir-conversa', {
      operator: 'operador', actor: 'gestor',
    }, 'v-1');
    await vi.waitFor(() => expect(cliente.atribuirConversa).toHaveBeenCalledWith('v-1', {
      operator: 'operador', actor: 'gestor',
    }));

    preencherEEnviar(root, 'encerrar-conversa', { actor: 'gestor' }, 'v-1');
    await vi.waitFor(() => expect(cliente.encerrarConversa).toHaveBeenCalledWith('v-1', {
      actor: 'gestor',
    }));

    preencherEEnviar(root, 'registrar-tag', {
      tag: 'urgente', actor: 'gestor',
    }, 'v-1');
    await vi.waitFor(() => expect(cliente.adicionarTag).toHaveBeenCalledWith('v-1', {
      tag: 'urgente', actor: 'gestor',
    }));

    preencherEEnviar(root, 'registrar-mensagem', {
      body: 'Recebido', actor: 'gestor',
    }, 'v-1');
    await vi.waitFor(() => expect(cliente.registrarMensagem).toHaveBeenCalledWith('v-1', {
      body: 'Recebido', actor: 'gestor',
    }));

    preencherEEnviar(root, 'enviar-whatsapp', { message: 'Olá' }, 'v-1');
    await vi.waitFor(() => expect(cliente.enviarWhatsapp).toHaveBeenCalledWith('v-1', {
      message: 'Olá',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade whatsapp.send ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('erro bruto do fornecedor');
    expect(root.textContent).toContain('Nenhuma mensagem externa foi entregue');

    preencherEEnviar(root, 'notificar-email', { message: 'Aviso' }, 'v-1');
    await vi.waitFor(() => expect(cliente.notificarEmail).toHaveBeenCalledWith('v-1', {
      message: 'Aviso',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Execução: exec-1'));
    expect(root.textContent).toContain('demo determinística do Core');
  });

  it('valida quantidade, registra pedido e bloqueia cobrança com segurança', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.cobrarPedido.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'erro bruto do fornecedor',
      retryable: false,
      trace_id: 'rastro-403',
    }, 403));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Contatos cadastrados'));

    navegar(root, 'catalogo');
    await vi.waitFor(() => expect(root.textContent).toContain('Novo item de catálogo'));
    preencherEEnviar(root, 'criar-item-catalogo', {
      sku: 'SKU-2', name: 'Produto 2', amountCents: '500',
      currency: 'BRL', available: 'true',
    });
    await vi.waitFor(() => expect(cliente.criarItemCatalogo).toHaveBeenCalledWith({
      sku: 'SKU-2', name: 'Produto 2', amountCents: 500,
      currency: 'BRL', available: true,
    }));
    preencherEEnviar(root, 'alternar-disponibilidade', {
      available: 'false', actor: 'gestor',
    }, 'i-1');
    await vi.waitFor(() => expect(cliente.alternarDisponibilidade).toHaveBeenCalledWith('i-1', {
      available: false, actor: 'gestor',
    }));

    navegar(root, 'pedidos');
    await vi.waitFor(() => expect(root.textContent).toContain('Novo pedido via conversa'));
    preencherEEnviar(root, 'criar-pedido', {
      conversationId: 'v-1', sku: 'SKU-1', quantity: '0', actor: 'gestor',
    });
    await vi.waitFor(() => expect(root.textContent).toContain('Quantidade inválida'));
    expect(cliente.criarPedido).not.toHaveBeenCalled();

    preencherEEnviar(root, 'criar-pedido', {
      conversationId: 'v-1', sku: 'SKU-1', quantity: '2', actor: 'gestor',
    });
    await vi.waitFor(() => expect(cliente.criarPedido).toHaveBeenCalledWith({
      conversationId: 'v-1',
      items: [{ sku: 'SKU-1', quantity: 2 }],
      actor: 'gestor',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Pedido registrado como pendente de homologação',
    ));
    expect(root.textContent).toContain('240,00');

    clicar(root, 'cobrar-pedido', 'o-1');
    await vi.waitFor(() => expect(cliente.cobrarPedido).toHaveBeenCalledWith('o-1'));
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade payment.charge ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('erro bruto do fornecedor');
    expect(root.textContent).toContain('Nenhum pagamento foi confirmado');
  });

  it('mostra integrações declaradas sem qualquer credencial', async () => {
    const root = document.getElementById('app')!;
    entrar(root, clienteFalso());
    await vi.waitFor(() => expect(root.textContent).toContain('Contatos cadastrados'));

    navegar(root, 'integracoes');
    await vi.waitFor(() => expect(root.textContent).toContain('Dependências declaradas'));
    expect(root.textContent).toContain('RCAFácil');
    expect(root.textContent).not.toContain('CLASSIXMAIL');
    expect(root.textContent).toContain('CLASSIXPAY');
    expect(root.textContent).not.toMatch(/apiToken|clientSecret|whatsappToken|providerKey/i);
  });

  it('mostra erro da API sem interromper a aplicação', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.listarContatos.mockRejectedValueOnce(new Error('falha de rede'));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Não foi possível concluir'));
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('Contatos cadastrados');
  });

  it('aplica e restaura o ambiente do COLOR STUDIO sem CSS local', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.visualPreferences.mockResolvedValueOnce({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
      origem: 'usuario', escopoEscrita: 'usuario',
    });
    entrar(root, cliente);

    await vi.waitFor(() => expect(root.textContent).toContain('Contatos cadastrados'));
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
