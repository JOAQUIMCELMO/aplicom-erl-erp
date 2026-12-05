// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteClassixmail } from '../../src/api/classixmail.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import type { LeitorConta, MensagemComAnotacao, PreferenciaVisual } from '../../src/types.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import { criarApp } from '../../src/ui/app.js';

const conta = {
  id: 'acc-1',
  ownerUserId: 'user-1',
  provider: 'imap',
  providerDisplayName: 'Conta principal',
  externalAccountRef: 'caixa@exemplo.com',
  imapHost: 'imap.exemplo.com',
  imapPort: 993,
  imapSecure: true,
  imapUsername: 'caixa@exemplo.com',
  mailbox: 'INBOX',
  status: 'active',
  lastSyncedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

/** Token só para rotular dono/leitor na tela; o backend é quem autoriza. */
function tokenDaSessao(): string {
  const payload = globalThis.btoa(JSON.stringify({ sub: 'user:user-1' }));
  return `cabecalho.${payload}.assinatura`;
}

const classificacao = {
  id: 'cls-1',
  tipo: 'fabrica' as const,
  nomeCurto: 'SP',
  nomeExibicao: 'Fábrica São Paulo',
  regras: { dominios: ['sp.com.br'] },
  ativo: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const mensagem: MensagemComAnotacao = {
  mensagem: {
    id: 'msg-1',
    accountId: 'acc-1',
    provider: 'imap',
    providerDisplayName: 'Conta principal',
    externalMessageId: 'pedido-1@sp.com.br',
    rawSha256: 'abc123',
    subject: 'Pedido 123',
    fromAddress: 'compras@sp.com.br',
    fromName: 'Compras SP',
    toAddresses: ['arquivo@empresa-a.com'],
    ccAddresses: [],
    sentAt: '2026-12-01T10:00:00.000Z',
    receivedAt: '2026-12-01T10:00:01.000Z',
    bodyText: 'Segue o pedido.',
    hasAttachments: true,
    attachmentCount: 1,
  },
  anotacao: {
    id: 'ano-1',
    messageId: 'msg-1',
    classificationId: 'cls-1',
    etiqueta: 'SP',
    etiquetaManual: false,
  },
  classificacao,
};

const anexo = {
  id: 'att-1',
  filename: 'pedido.pdf',
  contentType: 'application/pdf',
  sizeBytes: 2048,
  sha256: 'hash-do-anexo',
};

function clienteFalso() {
  return {
    saude: vi.fn(async () => ({ status: 'ok', app: 'APLICOM_CLASSIXMAIL' })),
    listarContas: vi.fn(async () => [conta]),
    criarConta: vi.fn(async () => conta),
    sincronizarConta: vi.fn(async () => ({
      fetched: 2, created: 2, hasMore: false, lastUid: 2,
    })),
    listarLeitores: vi.fn(async (): Promise<LeitorConta[]> => []),
    adicionarLeitor: vi.fn(async (_contaId: string, userId: string) => ({
      userId, grantedBy: 'user-1',
    })),
    removerLeitor: vi.fn(async () => ({ removido: true })),
    listarClassificacoes: vi.fn(async () => [classificacao]),
    criarClassificacao: vi.fn(async () => classificacao),
    atualizarClassificacao: vi.fn(async () => classificacao),
    listarMensagens: vi.fn(async () => [mensagem]),
    buscarMensagem: vi.fn(async () => mensagem),
    obterMensagemCrua: vi.fn(async () => new Blob(['From: compras@sp.com.br'])),
    listarAnexos: vi.fn(async () => [anexo]),
    obterAnexo: vi.fn(async () => new Blob(['conteúdo do anexo'])),
    anotarMensagem: vi.fn(async () => mensagem.anotacao),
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
      entrar: vi.fn(async () => ({ token: tokenDaSessao(), mfaRequerido: false })),
      verificarMfa: vi.fn(async () => tokenDaSessao()),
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

  it('entra, mostra o acervo e cadastra conta', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);

    await vi.waitFor(() => expect(root.textContent).toContain('Pedido 123'));
    expect(root.textContent).toContain('Conta principal');

    navegar(root, 'contas');
    await vi.waitFor(() => expect(root.textContent).toContain('Contas conectadas'));

    const formulario = root.querySelector<HTMLFormElement>('form[data-action="criar-conta"]')!;
    preencher(formulario, {
      provider: 'imap',
      providerDisplayName: 'Conta nova',
      externalAccountRef: 'nova@exemplo.com',
      imapHost: 'imap.exemplo.com',
      imapPort: '993',
      imapSecure: 'true',
      imapUsername: 'nova@exemplo.com',
      mailbox: 'INBOX',
      password: 'senha-da-caixa',
    });
    enviar(formulario);
    await vi.waitFor(() => expect(cliente.criarConta).toHaveBeenCalledWith({
      provider: 'imap',
      providerDisplayName: 'Conta nova',
      externalAccountRef: 'nova@exemplo.com',
      imapHost: 'imap.exemplo.com',
      imapPort: 993,
      imapSecure: true,
      imapUsername: 'nova@exemplo.com',
      mailbox: 'INBOX',
      password: 'senha-da-caixa',
    }));
  });

  it('sincroniza como dono e gerencia leitores da conta', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);

    await vi.waitFor(() => expect(root.textContent).toContain('Pedido 123'));
    navegar(root, 'contas');
    await vi.waitFor(() => expect(root.textContent).toContain('Contas conectadas'));

    clicar(root, 'sincronizar-conta', 'acc-1');
    await vi.waitFor(() => expect(cliente.sincronizarConta).toHaveBeenCalledWith('acc-1'));
    await vi.waitFor(() => expect(root.textContent).toContain('Sincronização concluída'));

    clicar(root, 'gerenciar-leitores', 'acc-1');
    await vi.waitFor(() => expect(cliente.listarLeitores).toHaveBeenCalledWith('acc-1'));
    await vi.waitFor(() => expect(root.textContent).toContain('Leitores de Conta principal'));

    const adicionar = root.querySelector<HTMLFormElement>('form[data-action="adicionar-leitor"]')!;
    preencher(adicionar, { userId: '11111111-1111-4111-8111-111111111111' });
    enviar(adicionar);
    await vi.waitFor(() => expect(cliente.adicionarLeitor).toHaveBeenCalledWith(
      'acc-1', '11111111-1111-4111-8111-111111111111',
    ));

    cliente.listarLeitores.mockResolvedValue([{
      userId: 'user-2', grantedBy: 'user-1',
      createdAt: '2026-01-02T00:00:00.000Z',
    }]);
    clicar(root, 'gerenciar-leitores', 'acc-1');
    await vi.waitFor(() => expect(root.textContent).toContain('user-2'));

    clicar(root, 'remover-leitor', 'user-2');
    await vi.waitFor(() => expect(cliente.removerLeitor).toHaveBeenCalledWith('acc-1', 'user-2'));
  });

  it('conclui o segundo fator antes de mostrar o acervo', async () => {
    const root = document.getElementById('app')!;
    const verificarMfa = vi.fn(async () => tokenDaSessao());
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
    await vi.waitFor(() => expect(root.textContent).toContain('Pedido 123'));
    expect(verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
  });

  it('filtra, abre o detalhe, baixa a cópia fiel e ajusta a etiqueta', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Pedido 123'));

    const filtros = root.querySelector<HTMLFormElement>('form[data-action="filtrar-mensagens"]')!;
    preencher(filtros, { etiqueta: 'SP', accountId: 'acc-1', texto: 'pedido' });
    enviar(filtros);
    await vi.waitFor(() => expect(cliente.listarMensagens).toHaveBeenLastCalledWith({
      etiqueta: 'SP', accountId: 'acc-1', texto: 'pedido',
    }));

    clicar(root, 'limpar-filtros');
    await vi.waitFor(() => expect(cliente.listarMensagens).toHaveBeenLastCalledWith({}));

    clicar(root, 'abrir-mensagem', 'msg-1');
    await vi.waitFor(() => expect(cliente.buscarMensagem).toHaveBeenCalledWith('msg-1'));
    await vi.waitFor(() => expect(root.textContent).toContain('Baixar cópia .eml'));
    expect(root.textContent).toContain('pedido.pdf');

    clicar(root, 'baixar-eml', 'msg-1');
    await vi.waitFor(() => expect(cliente.obterMensagemCrua).toHaveBeenCalledWith('msg-1'));

    clicar(root, 'baixar-anexo', 'msg-1');
    await vi.waitFor(() => expect(cliente.obterAnexo).toHaveBeenCalledWith('msg-1', 'att-1'));

    const anotacao = root.querySelector<HTMLFormElement>('form[data-action="anotar-mensagem"]')!;
    preencher(anotacao, { classificationId: 'cls-1', etiqueta: '' });
    enviar(anotacao);
    await vi.waitFor(() => expect(cliente.anotarMensagem).toHaveBeenCalledWith('msg-1', {
      classificationId: 'cls-1',
    }));
  });

  it('cria e edita etiqueta com regras determinísticas', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Pedido 123'));

    navegar(root, 'etiquetas');
    await vi.waitFor(() => expect(root.textContent).toContain('Etiquetas cadastradas'));

    const criar = root.querySelector<HTMLFormElement>('form[data-action="criar-etiqueta"]')!;
    preencher(criar, {
      tipo: 'fabrica',
      nomeCurto: 'Nova',
      nomeExibicao: 'Nova etiqueta',
      remetentes: '',
      dominios: 'novo.com.br',
      assuntos: 'cotação',
      palavras: '',
    });
    enviar(criar);
    await vi.waitFor(() => expect(cliente.criarClassificacao).toHaveBeenCalledWith({
      tipo: 'fabrica',
      nomeCurto: 'Nova',
      nomeExibicao: 'Nova etiqueta',
      regras: { dominios: ['novo.com.br'], assuntos: ['cotação'] },
    }));

    clicar(root, 'editar-etiqueta', 'cls-1');
    await vi.waitFor(() => expect(
      root.querySelector('form[data-action="atualizar-etiqueta"]'),
    ).not.toBeNull());

    const editar = root.querySelector<HTMLFormElement>('form[data-action="atualizar-etiqueta"]')!;
    preencher(editar, { nomeCurto: 'Renomeada', ativo: 'false' });
    enviar(editar);
    await vi.waitFor(() => expect(cliente.atualizarClassificacao).toHaveBeenCalledWith(
      'cls-1',
      expect.objectContaining({ nomeCurto: 'Renomeada', ativo: false }),
    ));
  });

  it('mostra erro da API sem interromper a aplicação', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.listarMensagens.mockRejectedValueOnce(new Error('falha de rede'));
    entrar(root, cliente);

    await vi.waitFor(() => expect(root.textContent).toContain('Não foi possível concluir'));
    expect(root.textContent).toContain('Filtrar acervo');
  });

  it('aplica e restaura o ambiente do COLOR STUDIO sem CSS local', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.visualPreferences.mockResolvedValueOnce({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
      origem: 'usuario', escopoEscrita: 'usuario',
    });
    entrar(root, cliente);

    await vi.waitFor(() => expect(root.textContent).toContain('Pedido 123'));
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
