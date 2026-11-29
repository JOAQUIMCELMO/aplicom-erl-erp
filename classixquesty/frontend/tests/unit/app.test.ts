// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/http.js';
import type { ClienteClassixquesty } from '../../src/api/classixquesty.js';
import type { CoreAuth } from '../../src/auth/core-auth.js';
import type { PreferenciaVisual } from '../../src/types.js';
import { armazenamentoMemoria } from '../../src/auth/session.js';
import { criarApp } from '../../src/ui/app.js';

const formulario = {
  id: 'f-1', title: 'Pesquisa anual', description: 'Avaliação interna',
  status: 'draft' as const, anonymous: true, consentRequired: true,
  closesAt: '2026-12-31T23:59:00.000Z', version: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const pergunta = {
  id: 'p-1', formId: 'f-1', key: 'nota', label: 'Como você avalia?',
  type: 'scale' as const, required: true, options: null, position: 1,
};

const resposta = {
  id: 'r-1', formId: 'f-1', anonymous: true, consent: true,
  answers: [{ key: 'nota', value: 4 }],
  createdAt: '2026-01-01T00:00:00.000Z',
};

const relatorio = {
  total: 1,
  porPergunta: [{
    key: 'nota', label: 'Como você avalia?', type: 'scale' as const,
    contagem: 1, distribuicao: { '4': 1 },
  }],
  minimoAmostral: 5,
};

function clienteFalso() {
  return {
    saude: vi.fn(async () => ({ status: 'ok', app: 'APLICOM_CLASSIXQUESTY' })),
    listarFormularios: vi.fn(async () => [formulario]),
    criarFormulario: vi.fn(async () => formulario),
    buscarFormulario: vi.fn(async () => formulario),
    listarPerguntas: vi.fn(async () => [pergunta]),
    criarPergunta: vi.fn(async () => pergunta),
    publicarFormulario: vi.fn(async () => ({
      id: 'f-1', status: 'published', version: 1,
      publishedAt: '2026-01-02T00:00:00.000Z',
    })),
    encerrarFormulario: vi.fn(async () => ({ ...formulario, status: 'closed' })),
    convidarEmail: vi.fn(async () => ({
      execution_id: 'exec-1', trace_id: 'rastro-1', enviado: true,
      participantKey: 'chave-1',
    })),
    publicarExterno: vi.fn(async () => ({ bloqueado: false })),
    lembrar: vi.fn(async () => ({ bloqueado: false })),
    listarRespostas: vi.fn(async () => [resposta]),
    registrarResposta: vi.fn(async () => resposta),
    anonimizarResposta: vi.fn(async () => ({ ...resposta, anonimizada: true })),
    excluirResposta: vi.fn(async () => resposta),
    relatorio: vi.fn(async () => relatorio),
    listarEventos: vi.fn(async () => [
      { type: 'create', actor: 'gestor', createdAt: '2026-01-01T00:00:00.000Z' },
      { type: 'invite', actor: 'gestor', createdAt: '2026-01-01T00:00:00.000Z' },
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
    clienteFactory: () => cliente as unknown as ClienteClassixquesty,
    configuracao: {
      coreUrl: 'http://core', classixquestyUrl: 'http://classixquesty',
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

    await vi.waitFor(() => expect(root.textContent).toContain('Formulários cadastrados'));
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('survey.create');
    expect(root.textContent).toContain('notification.push');
    expect(root.textContent).toContain('Nenhuma publicação externa');
    expect(root.textContent).toContain('Respostas registradas');
    expect(root.textContent).toContain('Convites por e-mail');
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
    await vi.waitFor(() => expect(root.textContent).toContain('Formulários cadastrados'));
    expect(verificarMfa).toHaveBeenCalledWith('token-pendente', '123456');
  });

  it('cria formulário com consentimento e prazo, perguntas, publicação e convite', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Formulários cadastrados'));

    navegar(root, 'formularios');
    await vi.waitFor(() => expect(root.textContent).toContain('Novo formulário'));
    preencherEEnviar(root, 'criar-formulario', {
      title: 'Pesquisa anual', description: 'Avaliação interna',
      anonymous: 'true', consentRequired: 'true',
      closesAt: '2026-12-31T23:59',
    });
    await vi.waitFor(() => expect(cliente.criarFormulario).toHaveBeenCalledWith({
      title: 'Pesquisa anual', description: 'Avaliação interna',
      anonymous: true, consentRequired: true,
      closesAt: '2026-12-31T23:59',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Formulário criado como rascunho',
    ));

    preencherEEnviar(root, 'criar-pergunta', {
      key: 'nota', label: 'Como você avalia?', type: 'scale',
      required: 'true', options: '', position: '1',
    });
    await vi.waitFor(() => expect(cliente.criarPergunta).toHaveBeenCalledWith('f-1', {
      key: 'nota', label: 'Como você avalia?', type: 'scale',
      required: true, position: 1,
    }));

    preencherEEnviar(root, 'publicar-formulario', { actor: 'gestor' }, 'f-1');
    await vi.waitFor(() => expect(cliente.publicarFormulario).toHaveBeenCalledWith('f-1', {
      actor: 'gestor',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('versão 1'));
    expect(root.textContent).toContain('Nenhuma publicação externa');

    preencherEEnviar(root, 'convidar-email', {
      email: 'ana@exemplo.com', message: 'Participe',
    }, 'f-1');
    await vi.waitFor(() => expect(cliente.convidarEmail).toHaveBeenCalledWith('f-1', {
      email: 'ana@exemplo.com', message: 'Participe',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Execução: exec-1'));
    expect(root.textContent).toContain('Nenhum lembrete push');
  });

  it('mostra bloqueio seguro de survey.create e notification.push', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.publicarExterno.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'erro bruto do fornecedor',
      retryable: false,
      trace_id: 'rastro-403',
    }, 403));
    cliente.lembrar.mockRejectedValueOnce(new ApiError({
      code: 'CAPABILITY_NOT_PUBLISHED',
      message: 'erro bruto do fornecedor',
      retryable: false,
      trace_id: 'rastro-403',
    }, 403));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Formulários cadastrados'));

    navegar(root, 'formularios');
    await vi.waitFor(() => expect(root.textContent).toContain('Novo formulário'));
    preencherEEnviar(root, 'publicar-externo', {}, 'f-1');
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade survey.create ainda não está publicada',
    ));
    expect(root.textContent).not.toContain('erro bruto do fornecedor');
    expect(root.textContent).toContain('Nenhuma publicação externa de pesquisa foi feita');

    preencherEEnviar(root, 'lembrar', { email: 'ana@exemplo.com' }, 'f-1');
    await vi.waitFor(() => expect(root.textContent).toContain(
      'Ação bloqueada com segurança: a capacidade notification.push ainda não está publicada',
    ));
    expect(root.textContent).toContain('Nenhum lembrete push foi realizado');
  });

  it('registra resposta, anonimiza e exclui conforme LGPD sem expor identidade', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Formulários cadastrados'));

    navegar(root, 'respostas');
    await vi.waitFor(() => expect(root.textContent).toContain('Registrar resposta (participante)'));
    clicar(root, 'selecionar-formulario', 'f-1');
    await vi.waitFor(() => expect(root.textContent).toContain('Anônima — sem identidade'));

    preencherEEnviar(root, 'registrar-resposta', {
      formId: 'f-1', participantKey: 'chave-1', consent: 'true', answer_nota: '4',
    });
    await vi.waitFor(() => expect(cliente.registrarResposta).toHaveBeenCalledWith('f-1', {
      participantKey: 'chave-1', consent: true,
      answers: [{ key: 'nota', value: 4 }], origin: 'interface',
    }));

    preencherEEnviar(root, 'anonimizar-resposta', { actor: 'gestor' }, 'r-1');
    await vi.waitFor(() => expect(cliente.anonimizarResposta).toHaveBeenCalledWith('r-1', {
      actor: 'gestor',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Resposta anonimizada conforme LGPD'));

    preencherEEnviar(root, 'excluir-resposta', {
      actor: 'gestor', policy: 'delete',
    }, 'r-1');
    await vi.waitFor(() => expect(cliente.excluirResposta).toHaveBeenCalledWith('r-1', {
      actor: 'gestor', policy: 'delete',
    }));
    await vi.waitFor(() => expect(root.textContent).toContain('Resposta excluída conforme LGPD'));
    expect(root.textContent).toContain('Nenhuma identidade de participante é exibida');
  });

  it('mostra relatório agregado com mínimo amostral e sem participante', async () => {
    const root = document.getElementById('app')!;
    entrar(root, clienteFalso());
    await vi.waitFor(() => expect(root.textContent).toContain('Formulários cadastrados'));

    navegar(root, 'relatorios');
    await vi.waitFor(() => expect(root.textContent).toContain('Selecionar formulário'));
    clicar(root, 'selecionar-formulario', 'f-1');
    await vi.waitFor(() => expect(root.textContent).toContain('Mínimo amostral'));
    expect(root.textContent).toContain('Nenhum dado de participante aparece neste relatório');
    expect(root.textContent).toContain('Como você avalia?');
  });

  it('mostra homologação sem qualquer credencial de provedor', async () => {
    const root = document.getElementById('app')!;
    entrar(root, clienteFalso());
    await vi.waitFor(() => expect(root.textContent).toContain('Formulários cadastrados'));

    navegar(root, 'homologacao');
    await vi.waitFor(() => expect(root.textContent).toContain('Situação das capacidades'));
    expect(root.textContent).toContain('Executável — demo determinística');
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).not.toMatch(/apiToken|clientSecret|providerKey|surveyToken/i);
  });

  it('mostra erro da API sem interromper a aplicação', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.listarFormularios.mockRejectedValueOnce(new Error('falha de rede'));
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Não foi possível concluir'));
    expect(root.textContent).toContain('A HOMOLOGAR');
    expect(root.textContent).toContain('Formulários cadastrados');
  });

  it('aplica e restaura o ambiente do COLOR STUDIO sem CSS local', async () => {
    const root = document.getElementById('app')!;
    const cliente = clienteFalso();
    cliente.visualPreferences.mockResolvedValueOnce({
      ambiente: 'APC-COLOR-023', modo: 'escuro',
      origem: 'usuario', escopoEscrita: 'usuario',
    });
    entrar(root, cliente);
    await vi.waitFor(() => expect(root.textContent).toContain('Formulários cadastrados'));

    const casca = root.firstElementChild!;
    expect(casca.getAttribute('data-apc-ambiente')).toBe('APC-COLOR-023');
    expect(casca.getAttribute('data-apc-modo')).toBe('escuro');

    const seletor = root.querySelector<HTMLFormElement>('form[data-action="visual"]')!;
    expect(seletor.querySelector<HTMLSelectElement>('[name="ambiente"]')!.value)
      .toBe('APC-COLOR-023');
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
});
