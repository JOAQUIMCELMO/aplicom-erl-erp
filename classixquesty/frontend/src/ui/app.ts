import {
  criarClienteClassixquesty, type ClienteClassixquesty,
} from '../api/classixquesty.js';
import { ApiError, type FetchImpl } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  Contadores, Formulario, Pergunta, PreferenciaVisual, TipoPergunta,
} from '../types.js';
import {
  opcoesDe, posicaoDe, valorDaResposta,
} from './format.js';
import {
  renderFormularios, renderHomologacao, renderLogin, renderMfa,
  renderRelatorios, renderRespostas, renderShell, renderVisaoGeral,
} from './render.js';

type Secao =
  | 'visao-geral' | 'formularios' | 'respostas'
  | 'relatorios' | 'homologacao';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

interface Dados {
  contadores?: Contadores;
  formularios?: Formulario[];
  perguntas?: Pergunta[];
  respostas?: import('../types.js').Resposta[];
  relatorio?: import('../types.js').Relatorio;
  eventos?: import('../types.js').EventoFormulario[];
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteClassixquesty | null;
  formularioSelecionado: string | null;
  convitesSessao: number;
  dados: Dados;
  preferenciaVisual: PreferenciaVisual | null;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (classixquestyUrl: string, token: string) => ClienteClassixquesty;
  fetchImpl?: FetchImpl;
}

export interface Aplicacao {
  iniciar(): void;
}

function campos(formulario: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(formulario).entries()].map(([chave, valor]) => [chave, String(valor)]),
  );
}

function textoDeErro(erro: unknown): string {
  if (erro instanceof ApiError) {
    return `${erro.code}: ${erro.message} (rastro ${erro.traceId})`;
  }
  return 'Não foi possível concluir a solicitação.';
}

/** Bloqueio de capacidade vira mensagem segura, sem detalhe do fornecedor. */
function mensagemDeBloqueio(
  erro: unknown,
  capacidade: string,
  efeito: string,
): string | null {
  if (erro instanceof ApiError
    && erro.status === 403
    && erro.code === 'CAPABILITY_NOT_PUBLISHED') {
    return `Ação bloqueada com segurança: a capacidade ${capacidade} ainda não está publicada. ${efeito}`;
  }
  return null;
}

function vazio<T>(valor: readonly T[] | undefined): T[] {
  return valor ? [...valor] : [];
}

export function criarApp(
  root: HTMLElement,
  dependencias: Dependencias = {},
): Aplicacao {
  const configuracao = dependencias.configuracao ?? lerConfig();
  const armazenamento = dependencias.armazenamento ?? armazenamentoSessao();
  const coreAuth = dependencias.coreAuth
    ?? criarCoreAuth(configuracao.coreUrl, dependencias.fetchImpl);
  const clienteFactory = dependencias.clienteFactory
    ?? ((
      url: string, token: string,
    ) => criarClienteClassixquesty(url, token, dependencias.fetchImpl));

  const estado: Estado = {
    vista: 'login',
    secao: 'visao-geral',
    tokenPendente: null,
    cliente: null,
    formularioSelecionado: null,
    convitesSessao: 0,
    dados: {},
    preferenciaVisual: null,
  };

  function conteudo(): string {
    switch (estado.secao) {
      case 'visao-geral':
        return renderVisaoGeral(estado.dados.contadores ?? {
          formularios: 0, respostas: 0, convites: 0,
        });
      case 'formularios':
        return renderFormularios(
          vazio(estado.dados.formularios),
          vazio(estado.dados.perguntas),
          estado.formularioSelecionado ?? undefined,
          vazio(estado.dados.eventos),
        );
      case 'respostas':
        return renderRespostas(
          vazio(estado.dados.respostas),
          vazio(estado.dados.formularios),
          vazio(estado.dados.perguntas),
          estado.formularioSelecionado ?? undefined,
        );
      case 'relatorios':
        return renderRelatorios(
          estado.dados.relatorio,
          vazio(estado.dados.formularios),
          estado.formularioSelecionado ?? undefined,
        );
      case 'homologacao':
        return renderHomologacao();
    }
  }

  function aplicarAtributosVisuais(): void {
    const casca = root.firstElementChild;
    if (!casca) return;
    if (estado.preferenciaVisual?.ambiente) {
      casca.setAttribute('data-apc-ambiente', estado.preferenciaVisual.ambiente);
      casca.setAttribute('data-apc-modo', estado.preferenciaVisual.modo);
    } else {
      casca.removeAttribute('data-apc-ambiente');
      casca.removeAttribute('data-apc-modo');
    }
    const ambiente = root.querySelector<HTMLSelectElement>('select[name="ambiente"]');
    if (ambiente) ambiente.value = estado.preferenciaVisual?.ambiente ?? '';
    const modo = root.querySelector<HTMLSelectElement>('select[name="modo"]');
    if (modo) modo.value = estado.preferenciaVisual?.modo ?? 'claro';
  }

  function restaurarFoco(anterior: HTMLElement | null): void {
    const alerta = root.querySelector<HTMLElement>('[role="alert"]');
    let equivalente: HTMLElement | null = null;
    if (anterior && !alerta) {
      const partes = ['data-action', 'data-id', 'data-secao']
        .map((atributo) => {
          const valor = anterior.getAttribute(atributo);
          return valor ? '[' + atributo + '="' + valor.replace(/"/g, '\\"') + '"]' : '';
        })
        .filter(Boolean);
      if (partes.length) equivalente = root.querySelector<HTMLElement>(partes.join(''));
    }
    const destino = alerta ?? equivalente ?? (anterior ? root.querySelector<HTMLElement>('h1') : null);
    if (!destino) return;
    destino.setAttribute('tabindex', '-1');
    destino.focus();
  }

  function desenhar(): void {
    const anterior = root.contains(document.activeElement)
      ? document.activeElement as HTMLElement
      : null;
    root.innerHTML = estado.vista === 'login'
      ? renderLogin(estado.mensagem)
      : estado.vista === 'mfa'
        ? renderMfa(estado.mensagem)
        : renderShell(
          estado.secao, conteudo(), estado.mensagem,
          estado.preferenciaVisual ?? undefined,
        );
    aplicarAtributosVisuais();
    restaurarFoco(anterior);
  }

  async function carregar(secao: Secao): Promise<void> {
    const cliente = estado.cliente;
    if (!cliente) return;
    const selecionado = estado.formularioSelecionado;

    switch (secao) {
      case 'visao-geral': {
        const formularios = await cliente.listarFormularios();
        const [respostas, eventos] = await Promise.all([
          Promise.all(formularios.map((formulario) =>
            cliente.listarRespostas(formulario.id))),
          Promise.all(formularios.map((formulario) =>
            cliente.listarEventos(formulario.id))),
        ]);
        estado.dados.formularios = formularios;
        estado.dados.contadores = {
          formularios: formularios.length,
          respostas: respostas.reduce((total, itens) => total + itens.length, 0),
          convites: eventos.flat()
            .filter((evento) => /invite|convite/i.test(evento.type)).length
            + estado.convitesSessao,
        };
        break;
      }
      case 'formularios': {
        const formularios = await cliente.listarFormularios();
        estado.dados.formularios = formularios;
        if (selecionado) {
          const [perguntas, eventos] = await Promise.all([
            cliente.listarPerguntas(selecionado),
            cliente.listarEventos(selecionado),
          ]);
          estado.dados.perguntas = perguntas;
          estado.dados.eventos = eventos;
        } else {
          estado.dados.perguntas = [];
          estado.dados.eventos = [];
        }
        break;
      }
      case 'respostas': {
        const formularios = await cliente.listarFormularios();
        estado.dados.formularios = formularios;
        if (selecionado) {
          const [respostas, perguntas] = await Promise.all([
            cliente.listarRespostas(selecionado),
            cliente.listarPerguntas(selecionado),
          ]);
          estado.dados.respostas = respostas;
          estado.dados.perguntas = perguntas;
        } else {
          estado.dados.respostas = [];
          estado.dados.perguntas = [];
        }
        break;
      }
      case 'relatorios': {
        const formularios = await cliente.listarFormularios();
        estado.dados.formularios = formularios;
        estado.dados.relatorio = selecionado
          ? await cliente.relatorio(selecionado)
          : undefined;
        break;
      }
      case 'homologacao':
        break;
    }
  }

  async function recarregar(mensagem?: Mensagem): Promise<void> {
    estado.mensagem = undefined;
    try {
      await carregar(estado.secao);
      estado.mensagem = mensagem;
    } catch (erro) {
      estado.mensagem = { tipo: 'erro', texto: textoDeErro(erro) };
    }
    desenhar();
  }

  async function carregarVisual(): Promise<void> {
    if (!estado.cliente) return;
    estado.preferenciaVisual = await estado.cliente.visualPreferences();
  }

  async function entrar(token: string): Promise<void> {
    armazenamento.salvar(token);
    estado.cliente = clienteFactory(configuracao.classixquestyUrl, token);
    estado.tokenPendente = null;
    estado.vista = 'app';
    estado.secao = 'visao-geral';
    estado.formularioSelecionado = null;
    estado.convitesSessao = 0;
    estado.dados = {};
    await carregarVisual();
    await recarregar();
  }

  async function processar(acao: string, elemento: HTMLElement): Promise<void> {
    const formulario = elemento instanceof HTMLFormElement
      ? elemento
      : elemento.closest('form');
    const dados = formulario ? campos(formulario) : {};
    const id = elemento.dataset.id ?? '';
    const cliente = estado.cliente;

    switch (acao) {
      case 'login': {
        estado.mensagem = undefined;
        try {
          const resultado = await coreAuth.entrar(
            dados.email ?? '', dados.password ?? '', dados.tenantId ?? '',
          );
          if (resultado.mfaRequerido) {
            estado.vista = 'mfa';
            estado.tokenPendente = resultado.token;
            desenhar();
          } else {
            await entrar(resultado.token);
          }
        } catch (erro) {
          estado.mensagem = { tipo: 'erro', texto: textoDeErro(erro) };
          desenhar();
        }
        return;
      }
      case 'mfa': {
        if (!estado.tokenPendente) return;
        try {
          const token = await coreAuth.verificarMfa(
            estado.tokenPendente, dados.code ?? '',
          );
          await entrar(token);
        } catch (erro) {
          estado.mensagem = { tipo: 'erro', texto: textoDeErro(erro) };
          desenhar();
        }
        return;
      }
      case 'visual': {
        if (!cliente) return;
        const ambiente = dados.ambiente || null;
        try {
          estado.preferenciaVisual = await cliente.salvarVisualPreferences({
            ambiente,
            modo: dados.modo === 'escuro' ? 'escuro' : 'claro',
          });
          await recarregar({
            tipo: 'aviso',
            texto: ambiente
              ? `Ambiente ${ambiente} aplicado.`
              : 'Padrão oficial restaurado.',
          });
        } catch (erro) {
          estado.mensagem = { tipo: 'erro', texto: textoDeErro(erro) };
          desenhar();
        }
        return;
      }
      case 'logout': {
        const token = armazenamento.obter();
        if (token) {
          try {
            await coreAuth.sair(token);
          } catch {
            // A revogação local acontece mesmo se a rede falhar.
          }
        }
        armazenamento.limpar();
        estado.cliente = null;
        estado.dados = {};
        estado.preferenciaVisual = null;
        estado.vista = 'login';
        estado.mensagem = undefined;
        desenhar();
        return;
      }
      case 'nav': {
        const secao = elemento.dataset.secao as Secao | undefined;
        if (!secao) return;
        estado.secao = secao;
        await recarregar();
        return;
      }
      case 'selecionar-formulario': {
        estado.formularioSelecionado = id;
        await recarregar();
        return;
      }
      default:
        break;
    }

    if (!cliente) return;
    try {
      switch (acao) {
        case 'criar-formulario': {
          const criado = await cliente.criarFormulario({
            title: dados.title ?? '',
            description: dados.description || undefined,
            anonymous: dados.anonymous === 'true',
            consentRequired: dados.consentRequired === 'true',
            closesAt: dados.closesAt ?? '',
          });
          estado.formularioSelecionado = criado.id;
          await recarregar({
            tipo: 'aviso',
            texto: 'Formulário criado como rascunho. Nenhuma publicação externa de pesquisa foi feita e nenhum lembrete push foi realizado.',
          });
          return;
        }
        case 'criar-pergunta': {
          const posicao = posicaoDe(dados.position);
          if (typeof posicao === 'number' && Number.isNaN(posicao)) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Posição inválida: informe um número inteiro não negativo ou deixe em branco. Nenhuma pergunta foi registrada.',
            };
            desenhar();
            return;
          }
          const opcoes = opcoesDe(dados.options);
          await cliente.criarPergunta(id, {
            key: dados.key ?? '',
            label: dados.label ?? '',
            type: (dados.type ?? 'text') as TipoPergunta,
            required: dados.required === 'true',
            ...(opcoes.length > 0 ? { options: opcoes } : {}),
            ...(posicao === undefined ? {} : { position: posicao }),
          });
          await recarregar({
            tipo: 'aviso',
            texto: 'Pergunta registrada no rascunho. survey.create está A HOMOLOGAR: nenhuma publicação externa foi feita.',
          });
          return;
        }
        case 'publicar-formulario': {
          const publicado = await cliente.publicarFormulario(id, {
            actor: dados.actor ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: `Formulário publicado apenas no ambiente interno, versão ${publicado.version}. Nenhuma publicação externa (survey.create) foi feita e nenhum lembrete push foi realizado.`,
          });
          return;
        }
        case 'encerrar-formulario':
          await cliente.encerrarFormulario(id, { actor: dados.actor ?? '' });
          await recarregar({
            tipo: 'aviso',
            texto: 'Formulário encerrado. Nenhuma publicação externa de pesquisa foi feita.',
          });
          return;
        case 'convidar-email': {
          const convite = await cliente.convidarEmail(id, {
            email: dados.email ?? '',
            message: dados.message || undefined,
          });
          estado.convitesSessao += 1;
          await recarregar({
            tipo: 'aviso',
            texto: `Convite registrado por email.send (demo determinística do Core). Execução: ${convite.execution_id}. Rastro: ${convite.trace_id}. Nenhum lembrete push (notification.push) foi realizado.`,
          });
          return;
        }
        case 'publicar-externo': {
          const efeito = 'Nenhuma publicação externa de pesquisa foi feita.';
          try {
            await cliente.publicarExterno(id);
            await recarregar({
              tipo: 'aviso',
              texto: `survey.create não está publicada: ${efeito}`,
            });
          } catch (erro) {
            const bloqueio = mensagemDeBloqueio(erro, 'survey.create', efeito);
            await recarregar({
              tipo: bloqueio ? 'aviso' : 'erro',
              texto: bloqueio ?? textoDeErro(erro),
            });
          }
          return;
        }
        case 'lembrar': {
          const efeito = 'Nenhum lembrete push foi realizado.';
          try {
            await cliente.lembrar(id, { email: dados.email || undefined });
            await recarregar({
              tipo: 'aviso',
              texto: `notification.push não está publicada: ${efeito}`,
            });
          } catch (erro) {
            const bloqueio = mensagemDeBloqueio(erro, 'notification.push', efeito);
            await recarregar({
              tipo: bloqueio ? 'aviso' : 'erro',
              texto: bloqueio ?? textoDeErro(erro),
            });
          }
          return;
        }
        case 'registrar-resposta': {
          const formId = dados.formId || estado.formularioSelecionado || '';
          const perguntas = vazio(estado.dados.perguntas)
            .filter((pergunta) => pergunta.formId === formId);
          const answers = perguntas.map((pergunta) => ({
            key: pergunta.key,
            value: valorDaResposta(pergunta, dados[`answer_${pergunta.key}`] ?? ''),
          }));
          await cliente.registrarResposta(formId, {
            participantKey: dados.participantKey ?? '',
            consent: dados.consent === 'true',
            answers,
            origin: 'interface',
          });
          await recarregar({
            tipo: 'aviso',
            texto: 'Resposta registrada uma única vez por participante. Nenhuma publicação externa de pesquisa foi feita e nenhum lembrete push foi realizado.',
          });
          return;
        }
        case 'anonimizar-resposta':
          await cliente.anonimizarResposta(id, { actor: dados.actor ?? '' });
          await recarregar({
            tipo: 'aviso',
            texto: 'Resposta anonimizada conforme LGPD. Nenhuma identidade de participante é exibida.',
          });
          return;
        case 'excluir-resposta': {
          const policy = dados.policy === 'anonymize' ? 'anonymize' : 'delete';
          await cliente.excluirResposta(id, {
            actor: dados.actor ?? '',
            policy,
          });
          await recarregar({
            tipo: 'aviso',
            texto: policy === 'delete'
              ? 'Resposta excluída conforme LGPD. Nenhum dado de participante permanece nesta listagem.'
              : 'Resposta anonimizada conforme LGPD. Nenhum dado de participante permanece nesta listagem.',
          });
          return;
        }
        default:
          return;
      }
    } catch (erro) {
      estado.mensagem = { tipo: 'erro', texto: textoDeErro(erro) };
      desenhar();
    }
  }

  root.addEventListener('submit', (evento) => {
    const formulario = (evento.target as HTMLElement | null)?.closest?.('form');
    const acao = formulario?.dataset.action;
    if (!formulario || !acao) return;
    evento.preventDefault();
    void processar(acao, formulario);
  });

  root.addEventListener('click', (evento) => {
    const alvo = (evento.target as HTMLElement | null)?.closest?.('[data-action]') as HTMLElement | null | undefined;
    if (!alvo || alvo instanceof HTMLFormElement) return;
    if (alvo.closest('form')) return;
    const acao = alvo.dataset.action;
    if (!acao) return;
    void processar(acao, alvo);
  });

  return {
    iniciar: desenhar,
  };
}
