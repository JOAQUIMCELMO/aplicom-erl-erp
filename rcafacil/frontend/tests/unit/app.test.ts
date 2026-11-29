// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import type { ClienteRcafacil } from '../../src/api/rcafacil.js';
import type { PreferenciaVisual } from '../../src/types.js';
import { criarApp } from '../../src/ui/app.js';

const oportunidade = {
  id: 'op-1',
  contactId: 'c-1',
  title: 'Negócio',
  amountCents: 100_000,
  stage: 'proposal',
  probability: 50,
  ownerId: 'vendedor',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function clienteFalso() {
  return {
    previsao: vi.fn(async () => ({ por_etapa: [], total_cents: 0 })),
    listarMetas: vi.fn(async () => []),
    listarContatos: vi.fn(async () => []),
    criarContato: vi.fn(async () => ({
      id: 'c-1', name: 'Ana', email: 'ana@x.com', kind: 'person',
      createdAt: '2026-01-01T00:00:00.000Z',
    })),
    listarOportunidades: vi.fn(async () => []),
    buscarOportunidade: vi.fn(async () => oportunidade),
    historicoEtapas: vi.fn(async () => []),
    listarAtividades: vi.fn(async () => []),
    listarPropostas: vi.fn(async () => []),
    criarOportunidade: vi.fn(async () => oportunidade),
    moverEtapa: vi.fn(async () => oportunidade),
    criarAtividade: vi.fn(async () => ({})),
    concluirAtividade: vi.fn(async () => ({})),
    criarProposta: vi.fn(async () => ({})),
    submeterProposta: vi.fn(async () => ({})),
    aprovarProposta: vi.fn(async () => ({})),
    rejeitarProposta: vi.fn(async () => ({})),
    enviarProposta: vi.fn(async () => ({
      success: true as const,
      execution_id: 'exec-1',
      trace_id: 'rastro-1',
      connector_version: null,
    })),
    criarMeta: vi.fn(async () => ({})),
    calcularComissoes: vi.fn(async () => ({ criadas: 0, comissoes: [] })),
    listarComissoes: vi.fn(async () => []),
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
    const campo = formulario.querySelector<HTMLInputElement | HTMLSelectElement>(
      `[name="${nome}"]`,
    );
    if (!campo) throw new Error(`Campo ${nome} não encontrado.`);
    campo.value = valor;
  }
}

function enviar(formulario: HTMLFormElement): void {
  formulario.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

describe('aplicação no navegador', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });

  it('entra, carrega o painel e cadastra contato', async () => {
    const root = document.getElementById('app')!;
    const entrar = vi.fn(async () => ({ token: 'token-cheio', mfaRequerido: false }));
    const coreAuth = {
      entrar,
      verificarMfa: vi.fn(async () => 'token-cheio'),
      sair: vi.fn(async () => undefined),
    } as unknown as CoreAuth;
    const cliente = clienteFalso();

    criarApp(root, {
      coreAuth,
      armazenamento: armazenamentoMemoria(),
      clienteFactory: () => cliente as unknown as ClienteRcafacil,
      configuracao: { coreUrl: 'http://core', rcafacilUrl: 'http://rcafacil' },
    }).iniciar();

    expect(root.textContent).toContain('APLICOM RCAFácil');
    const login = root.querySelector<HTMLFormElement>('form[data-action="login"]')!;
    preencher(login, {
      email: 'usuario@empresa.com',
      password: 'senha-teste',
      tenantId: 'tenant-1',
    });
    enviar(login);

    await vi.waitFor(() => expect(root.textContent).toContain('Previsão de receita'));
    expect(entrar).toHaveBeenCalledWith('usuario@empresa.com', 'senha-teste', 'tenant-1');

    const contatos = [...root.querySelectorAll<HTMLElement>('[data-action="nav"]')]
      .find((botao) => botao.dataset.secao === 'contatos')!;
    contatos.click();
    await vi.waitFor(() => expect(root.textContent).toContain('Contatos cadastrados'));

    const formulario = root.querySelector<HTMLFormElement>('form[data-action="criar-contato"]')!;
    preencher(formulario, {
      name: 'Ana', email: 'ana@x.com', kind: 'organization',
    });
    enviar(formulario);
    await vi.waitFor(() => expect(cliente.criarContato).toHaveBeenCalledWith({
      name: 'Ana', email: 'ana@x.com', kind: 'organization',
    }));
  });

  it('conclui o segundo fator antes de mostrar o painel', async () => {
    const root = document.getElementById('app')!;
    const verificarMfa = vi.fn(async () => 'token-cheio');
    const coreAuth = {
      entrar: vi.fn(async () => ({ token: 'token-pendente', mfaRequerido: true })),
      verificarMfa,
      sair: vi.fn(async () => undefined),
    } as unknown as CoreAuth;
    const cliente = clienteFalso();

    criarApp(root, {
      coreAuth,
      armazenamento: armazenamentoMemoria(),
      clienteFactory: () => cliente as unknown as ClienteRcafacil,
      configuracao: { coreUrl: 'http://core', rcafacilUrl: 'http://rcafacil' },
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
    await vi.waitFor(() => expect(root.textContent).toContain('Previsão de receita'));
    expect(verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
  });

  it('mostra erro da API sem interromper a aplicação', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.listarContatos.mockRejectedValueOnce(new Error('falha de rede'));

    criarApp(root, {
      coreAuth: {
        entrar: vi.fn(async () => ({ token: 'token', mfaRequerido: false })),
        verificarMfa: vi.fn(async () => 'token'),
        sair: vi.fn(async () => undefined),
      } as unknown as CoreAuth,
      armazenamento: armazenamentoMemoria(),
      clienteFactory: () => cliente as unknown as ClienteRcafacil,
      configuracao: { coreUrl: 'http://core', rcafacilUrl: 'http://rcafacil' },
    }).iniciar();

    const login = root.querySelector<HTMLFormElement>('form[data-action="login"]')!;
    preencher(login, { email: 'a@b.com', password: 'senha', tenantId: 'tenant' });
    enviar(login);
    await vi.waitFor(() => expect(root.textContent).toContain('Previsão de receita'));

    const contatos = [...root.querySelectorAll<HTMLElement>('[data-action="nav"]')]
      .find((botao) => botao.dataset.secao === 'contatos')!;
    contatos.click();
    await vi.waitFor(() => expect(root.textContent).toContain('Não foi possível concluir'));
    expect(root.textContent).toContain('Contatos cadastrados');
  });

  it('aplica e restaura o ambiente do COLOR STUDIO sem CSS local', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.visualPreferences.mockResolvedValueOnce({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
      origem: 'usuario', escopoEscrita: 'usuario',
    });

    criarApp(root, {
      coreAuth: {
        entrar: vi.fn(async () => ({ token: 'token', mfaRequerido: false })),
        verificarMfa: vi.fn(async () => 'token'),
        sair: vi.fn(async () => undefined),
      } as unknown as CoreAuth,
      armazenamento: armazenamentoMemoria(),
      clienteFactory: () => cliente as unknown as ClienteRcafacil,
      configuracao: { coreUrl: 'http://core', rcafacilUrl: 'http://rcafacil' },
    }).iniciar();

    const login = root.querySelector<HTMLFormElement>('form[data-action="login"]')!;
    preencher(login, { email: 'a@b.com', password: 'senha', tenantId: 'tenant' });
    enviar(login);
    await vi.waitFor(() => expect(root.textContent).toContain('Previsão de receita'));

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

  it('P5: aplica a paleta pré-declarada via CSS oficial publicado', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.visualPreferences.mockResolvedValueOnce({
      ambiente: 'APC-CUSTOM-RCAFACIL-01', modo: 'claro',
      origem: 'empresa', escopoEscrita: 'usuario',
    });

    criarApp(root, {
      coreAuth: {
        entrar: vi.fn(async () => ({ token: 'token', mfaRequerido: false })),
        verificarMfa: vi.fn(async () => 'token'),
        sair: vi.fn(async () => undefined),
      } as unknown as CoreAuth,
      armazenamento: armazenamentoMemoria(),
      clienteFactory: () => cliente as unknown as ClienteRcafacil,
      configuracao: { coreUrl: 'http://core', rcafacilUrl: 'http://rcafacil' },
    }).iniciar();

    const login = root.querySelector<HTMLFormElement>('form[data-action="login"]')!;
    preencher(login, { email: 'a@b.com', password: 'senha', tenantId: 'tenant' });
    enviar(login);
    await vi.waitFor(() => expect(root.textContent).toContain('Previsão de receita'));

    const casca = root.firstElementChild!;
    expect(casca.getAttribute('data-apc-ambiente')).toBe('APC-COLOR-050');
    expect(casca.getAttribute('data-apc-paleta')).toBe('APC-CUSTOM-RCAFACIL-01');
    expect(root.querySelector('form[data-action="visual"]')!.textContent)
      .toContain('somente leitura');
  });
});
