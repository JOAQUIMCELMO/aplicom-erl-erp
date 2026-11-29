// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteClassixmail } from '../../src/api/classixmail.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import type { PreferenciaVisual } from '../../src/types.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import { criarApp } from '../../src/ui/app.js';

const caixa = {
  id: 'c-1', name: 'Principal', address: 'caixa@exemplo.com',
  createdAt: '2026-01-01T00:00:00.000Z',
};
const dominio = {
  id: 'd-1', domain: 'exemplo.com', status: 'verified',
  verifiedAt: '2026-01-02T00:00:00.000Z',
};
const template = {
  id: 't-1', name: 'Boas-vindas', subject: 'Olá', body: 'Corpo',
  status: 'approved',
};
const campanha = {
  id: 'cmp-1', name: 'Campanha', mailboxId: 'c-1', domainId: 'd-1',
  templateId: 't-1', status: 'sent',
  sentAt: '2026-01-03T00:00:00.000Z',
};

function clienteFalso() {
  return {
    saude: vi.fn(async () => ({ status: 'ok', app: 'APLICOM_CLASSIXMAIL' })),
    listarCaixas: vi.fn(async () => [caixa]),
    criarCaixa: vi.fn(async () => caixa),
    listarDominios: vi.fn(async () => [dominio]),
    criarDominio: vi.fn(async () => dominio),
    verificarDominio: vi.fn(async () => dominio),
    listarTemplates: vi.fn(async () => [template]),
    criarTemplate: vi.fn(async () => template),
    aprovarTemplate: vi.fn(async () => template),
    listarCampanhas: vi.fn(async () => [campanha]),
    criarCampanha: vi.fn(async () => campanha),
    buscarCampanha: vi.fn(async () => campanha),
    listarEnvios: vi.fn(async () => [{
      campaignId: 'cmp-1', recipientId: 'r-1', recipient: 'a@exemplo.com',
      executionId: 'exec-1', traceId: 'rastro-1', status: 'sent',
    }]),
    agendarCampanha: vi.fn(async () => campanha),
    enviarCampanha: vi.fn(async () => ({
      enviados: 2,
      ignorados: 0,
      executions: [
        {
          recipient_id: 'r-1', execution_id: 'exec-1', trace_id: 'rastro-1',
        },
        {
          recipient_id: 'r-2', execution_id: 'exec-2', trace_id: 'rastro-2',
        },
      ],
    })),
    listarDestinatarios: vi.fn(async () => [{
      id: 'r-1', campaignId: 'cmp-1', email: 'a@exemplo.com', optOut: false,
    }]),
    marcarOptOut: vi.fn(async () => ({
      id: 'r-1', campaignId: 'cmp-1', email: 'a@exemplo.com', optOut: true,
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

function entrar(root: HTMLElement, cliente: ReturnType<typeof clienteFalso>): void {
  criarApp(root, {
    coreAuth: {
      entrar: vi.fn(async () => ({ token: 'token-cheio', mfaRequerido: false })),
      verificarMfa: vi.fn(async () => 'token-cheio'),
      sair: vi.fn(async () => undefined),
    } as unknown as CoreAuth,
    armazenamento: armazenamentoMemoria(),
    clienteFactory: () => cliente as unknown as ClienteClassixmail,
    configuracao: { coreUrl: 'http://core', classixmailUrl: 'http://classixmail' },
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

  it('entra, mostra contadores e cadastra caixa', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);

    await vi.waitFor(() => expect(root.textContent).toContain('Domínios verificados'));
    expect(root.textContent).toContain('Campanhas enviadas');

    navegar(root, 'caixas');
    await vi.waitFor(() => expect(root.textContent).toContain('Caixas cadastradas'));

    const formulario = root.querySelector<HTMLFormElement>('form[data-action="criar-caixa"]')!;
    preencher(formulario, { name: 'Nova', address: 'nova@exemplo.com' });
    enviar(formulario);
    await vi.waitFor(() => expect(cliente.criarCaixa).toHaveBeenCalledWith({
      name: 'Nova', address: 'nova@exemplo.com',
    }));
  });

  it('conclui o segundo fator antes de mostrar o painel', async () => {
    const root = document.getElementById('app')!;
    const verificarMfa = vi.fn(async () => 'token-cheio');
    const cliente = clienteFalso();

    criarApp(root, {
      coreAuth: {
        entrar: vi.fn(async () => ({ token: 'token-pendente', mfaRequerido: true })),
        verificarMfa,
        sair: vi.fn(async () => undefined),
      } as unknown as CoreAuth,
      armazenamento: armazenamentoMemoria(),
      clienteFactory: () => cliente as unknown as ClienteClassixmail,
      configuracao: { coreUrl: 'http://core', classixmailUrl: 'http://classixmail' },
    }).iniciar();

    const login = root.querySelector<HTMLFormElement>('form[data-action="login"]')!;
    preencher(login, {
      email: 'usuario@empresa.com', password: 'senha', tenantId: 'tenant-1',
    });
    enviar(login);
    await vi.waitFor(() => expect(root.textContent).toContain('Verificação em duas etapas'));

    const mfa = root.querySelector<HTMLFormElement>('form[data-action="mfa"]')!;
    preencher(mfa, { code: '123456' });
    enviar(mfa);
    await vi.waitFor(() => expect(root.textContent).toContain('Domínios verificados'));
    expect(verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
  });

  it('verifica domínio, aprova template, agenda, envia e marca opt-out', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Domínios verificados'));

    navegar(root, 'dominios');
    await vi.waitFor(() => expect(root.textContent).toContain('Domínios cadastrados'));
    const verificar = root.querySelector<HTMLFormElement>('form[data-action="verificar-dominio"]')!;
    preencher(verificar, { actor: 'responsavel', evidence: 'aprovação interna' });
    enviar(verificar);
    await vi.waitFor(() => expect(cliente.verificarDominio).toHaveBeenCalledWith('d-1', {
      actor: 'responsavel', evidence: 'aprovação interna',
    }));

    navegar(root, 'templates');
    await vi.waitFor(() => expect(root.textContent).toContain('Templates cadastrados'));
    const aprovar = root.querySelector<HTMLFormElement>('form[data-action="aprovar-template"]')!;
    preencher(aprovar, { actor: 'aprovador' });
    enviar(aprovar);
    await vi.waitFor(() => expect(cliente.aprovarTemplate).toHaveBeenCalledWith('t-1', {
      actor: 'aprovador',
    }));

    navegar(root, 'campanhas');
    await vi.waitFor(() => expect(root.textContent).toContain('Nova campanha'));
    const formulario = root.querySelector<HTMLFormElement>('form[data-action="criar-campanha"]')!;
    preencher(formulario, {
      name: 'Campanha nova',
      mailboxId: 'c-1',
      domainId: 'd-1',
      templateId: 't-1',
      recipients: 'a@exemplo.com\nb@exemplo.com',
    });
    enviar(formulario);
    await vi.waitFor(() => expect(cliente.criarCampanha).toHaveBeenCalledWith({
      name: 'Campanha nova',
      mailboxId: 'c-1',
      domainId: 'd-1',
      templateId: 't-1',
      recipients: ['a@exemplo.com', 'b@exemplo.com'],
    }));

    clicar(root, 'agendar-campanha', 'cmp-1');
    await vi.waitFor(() => expect(cliente.agendarCampanha).toHaveBeenCalledWith('cmp-1'));

    clicar(root, 'detalhar-campanha', 'cmp-1');
    await vi.waitFor(() => expect(root.textContent).toContain('Envios da campanha'));
    expect(root.textContent).toContain('exec-1');

    clicar(root, 'enviar-campanha', 'cmp-1');
    await vi.waitFor(() => expect(root.textContent).toContain('Envio concluído'));
    expect(root.textContent).toContain('2 enviado(s), 0 ignorado(s)');
    expect(root.textContent).toContain('exec-2');

    navegar(root, 'destinatarios');
    await vi.waitFor(() => expect(
      root.querySelector('[data-action="opt-out"]'),
    ).not.toBeNull());
    clicar(root, 'opt-out', 'r-1');
    await vi.waitFor(() => expect(cliente.marcarOptOut).toHaveBeenCalledWith('r-1'));
  });

  it('mostra erro da API sem interromper a aplicação', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.listarDominios.mockRejectedValueOnce(new Error('falha de rede'));
    entrar(root, cliente);

    await vi.waitFor(() => expect(root.textContent).toContain('Não foi possível concluir'));
    expect(root.textContent).toContain('Domínios verificados');
  });

  it('aplica e restaura o ambiente do COLOR STUDIO sem CSS local', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.visualPreferences.mockResolvedValueOnce({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
      origem: 'usuario', escopoEscrita: 'usuario',
    });
    entrar(root, cliente);

    await vi.waitFor(() => expect(root.textContent).toContain('Domínios verificados'));
    const casca = root.firstElementChild!;
    expect(casca.getAttribute('data-apc-ambiente')).toBe('APC-COLOR-023');
    expect(casca.getAttribute('data-apc-modo')).toBe('escuro');

    const seletor = root.querySelector<HTMLFormElement>('form[data-action="visual"]')!;
    expect(seletor.querySelector<HTMLSelectElement>('[name="ambiente"]')!.value)
      .toBe('APC-COLOR-023');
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
  });
});
