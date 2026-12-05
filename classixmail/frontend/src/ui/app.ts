import {
  criarClienteClassixmail, type ClienteClassixmail,
} from '../api/classixmail.js';
import { ApiError, type FetchImpl } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  AnexoResumo, Classificacao, ContaEmail, FiltrosMensagens, LeitorConta,
  MensagemComAnotacao, PreferenciaVisual, RegrasClassificacao,
  TipoClassificacao,
} from '../types.js';
import {
  renderAcervo, renderContas, renderDetalheMensagem, renderErro,
  renderEtiquetas, renderLogin, renderMfa, renderShell,
} from './render.js';

type Secao = 'acervo' | 'contas' | 'etiquetas' | 'detalhe-mensagem';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

interface Dados {
  mensagens?: MensagemComAnotacao[];
  contas?: ContaEmail[];
  leitores?: LeitorConta[];
  classificacoes?: Classificacao[];
  detalhe?: MensagemComAnotacao;
  anexos?: AnexoResumo[];
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteClassixmail | null;
  usuarioId: string;
  mensagemId: string | null;
  classificacaoEditandoId: string | null;
  contaGerenciadaId: string | null;
  filtros: FiltrosMensagens;
  dados: Dados;
  preferenciaVisual: PreferenciaVisual | null;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (
    classixmailUrl: string, token: string,
  ) => ClienteClassixmail;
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

function vazio<T>(valor: readonly T[] | undefined): T[] {
  return valor ? [...valor] : [];
}

function listaDe(texto: string): string[] {
  return texto
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function regrasDe(dados: Record<string, string>): RegrasClassificacao {
  const regras: RegrasClassificacao = {
    remetentes: listaDe(dados.remetentes ?? ''),
    dominios: listaDe(dados.dominios ?? ''),
    assuntos: listaDe(dados.assuntos ?? ''),
    palavras: listaDe(dados.palavras ?? ''),
  };
  return Object.fromEntries(
    Object.entries(regras).filter(([, valor]) => valor.length > 0),
  ) as RegrasClassificacao;
}

function tipoDe(valor: string | undefined): TipoClassificacao {
  if (valor === 'pessoa') return 'pessoa';
  if (valor === 'diversos') return 'diversos';
  return 'fabrica';
}

/** Lê o `sub` do token apenas para rotular dono/leitor; a decisão é do backend. */
function idDoToken(token: string): string {
  try {
    const parte = token.split('.')[1];
    if (!parte) return '';
    const json = globalThis.atob(parte.replaceAll('-', '+').replaceAll('_', '/'));
    const claims = JSON.parse(json) as { sub?: unknown };
    const sub = typeof claims.sub === 'string' ? claims.sub : '';
    const [tipo, ...resto] = sub.split(':');
    return tipo === 'user' ? resto.join(':') : '';
  } catch {
    return '';
  }
}

function baixarBlob(blob: Blob, nome: string): void {
  if (typeof URL.createObjectURL !== 'function') return;
  const url = URL.createObjectURL(blob);
  const ancora = document.createElement('a');
  ancora.href = url;
  ancora.download = nome;
  ancora.rel = 'noopener';
  document.body.append(ancora);
  ancora.click();
  ancora.remove();
  URL.revokeObjectURL(url);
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
    ) => criarClienteClassixmail(url, token, dependencias.fetchImpl));

  const estado: Estado = {
    vista: 'login',
    secao: 'acervo',
    tokenPendente: null,
    cliente: null,
    usuarioId: '',
    mensagemId: null,
    classificacaoEditandoId: null,
    contaGerenciadaId: null,
    filtros: {},
    dados: {},
    preferenciaVisual: null,
  };

  function conteudo(): string {
    switch (estado.secao) {
      case 'acervo':
        return renderAcervo(
          vazio(estado.dados.mensagens),
          estado.filtros,
          vazio(estado.dados.contas),
          vazio(estado.dados.classificacoes),
        );
      case 'contas':
        return renderContas(
          vazio(estado.dados.contas),
          estado.usuarioId,
          estado.contaGerenciadaId,
          vazio(estado.dados.leitores),
        );
      case 'etiquetas': {
        const editando = estado.classificacaoEditandoId
          ? vazio(estado.dados.classificacoes)
            .find((item) => item.id === estado.classificacaoEditandoId)
          : null;
        return renderEtiquetas(vazio(estado.dados.classificacoes), editando);
      }
      case 'detalhe-mensagem':
        return estado.dados.detalhe
          ? renderDetalheMensagem(
            estado.dados.detalhe,
            vazio(estado.dados.anexos),
            vazio(estado.dados.classificacoes),
          )
          : renderErro('Mensagem arquivada não encontrada.');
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
          estado.secao === 'detalhe-mensagem' ? 'acervo' : estado.secao,
          conteudo(), estado.mensagem,
          estado.preferenciaVisual ?? undefined,
        );
    aplicarAtributosVisuais();
    restaurarFoco(anterior);
  }

  async function carregar(secao: Secao): Promise<void> {
    const cliente = estado.cliente;
    if (!cliente) return;
    switch (secao) {
      case 'acervo': {
        const [mensagens, contas, classificacoes] = await Promise.all([
          cliente.listarMensagens(estado.filtros),
          cliente.listarContas(),
          cliente.listarClassificacoes(),
        ]);
        estado.dados.mensagens = mensagens;
        estado.dados.contas = contas;
        estado.dados.classificacoes = classificacoes;
        break;
      }
      case 'contas': {
        estado.dados.contas = await cliente.listarContas();
        const gerenciada = estado.contaGerenciadaId
          ? estado.dados.contas.find(
            (conta) => conta.id === estado.contaGerenciadaId
              && conta.ownerUserId === estado.usuarioId,
          )
          : undefined;
        if (!gerenciada) {
          estado.contaGerenciadaId = null;
          estado.dados.leitores = [];
          break;
        }
        estado.dados.leitores = await cliente.listarLeitores(gerenciada.id);
        break;
      }
      case 'etiquetas':
        estado.dados.classificacoes = await cliente.listarClassificacoes();
        break;
      case 'detalhe-mensagem': {
        const mensagemId = estado.mensagemId;
        if (!mensagemId) throw new Error('Mensagem não selecionada.');
        const [detalhe, anexos, classificacoes] = await Promise.all([
          cliente.buscarMensagem(mensagemId),
          cliente.listarAnexos(mensagemId),
          cliente.listarClassificacoes(),
        ]);
        estado.dados.detalhe = detalhe;
        estado.dados.anexos = anexos;
        estado.dados.classificacoes = classificacoes;
        break;
      }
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
    estado.cliente = clienteFactory(configuracao.classixmailUrl, token);
    estado.tokenPendente = null;
    estado.vista = 'app';
    estado.usuarioId = idDoToken(token);
    estado.secao = 'acervo';
    estado.mensagemId = null;
    estado.classificacaoEditandoId = null;
    estado.contaGerenciadaId = null;
    estado.filtros = {};
    estado.dados = {};
    await carregarVisual();
    await recarregar();
  }

  async function processar(acao: string, elemento: HTMLElement): Promise<void> {
    const formulario = elemento instanceof HTMLFormElement
      ? elemento
      : elemento.closest('form');
    const dados = formulario ? campos(formulario) : {};
    const id = elemento.dataset.id ?? estado.mensagemId ?? '';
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
        estado.usuarioId = '';
        estado.mensagemId = null;
        estado.classificacaoEditandoId = null;
        estado.contaGerenciadaId = null;
        estado.filtros = {};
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
        estado.classificacaoEditandoId = null;
        if (secao !== 'contas') estado.contaGerenciadaId = null;
        await recarregar();
        return;
      }
      case 'abrir-mensagem':
        estado.mensagemId = id;
        estado.secao = 'detalhe-mensagem';
        await recarregar();
        return;
      case 'voltar-acervo':
        estado.mensagemId = null;
        estado.secao = 'acervo';
        await recarregar();
        return;
      case 'filtrar-mensagens':
        estado.filtros = {
          etiqueta: dados.etiqueta || undefined,
          accountId: dados.accountId || undefined,
          texto: dados.texto?.trim() || undefined,
        };
        estado.secao = 'acervo';
        await recarregar();
        return;
      case 'limpar-filtros':
        estado.filtros = {};
        estado.secao = 'acervo';
        await recarregar();
        return;
      case 'editar-etiqueta':
        estado.classificacaoEditandoId = id;
        estado.secao = 'etiquetas';
        await recarregar();
        return;
      case 'cancelar-edicao-etiqueta':
        estado.classificacaoEditandoId = null;
        await recarregar();
        return;
      default:
        break;
    }

    if (!cliente) return;
    try {
      switch (acao) {
        case 'criar-conta': {
          const porta = Number(dados.imapPort);
          if (!Number.isInteger(porta) || porta < 1 || porta > 65_535) {
            throw new Error('Informe uma porta IMAP válida.');
          }
          await cliente.criarConta({
            provider: dados.provider?.trim() || 'imap',
            providerDisplayName: dados.providerDisplayName?.trim()
              || dados.imapHost?.trim()
              || '',
            externalAccountRef: dados.externalAccountRef?.trim()
              || dados.imapUsername?.trim()
              || '',
            imapHost: dados.imapHost?.trim() ?? '',
            imapPort: porta,
            imapSecure: dados.imapSecure !== 'false',
            imapUsername: dados.imapUsername?.trim() ?? '',
            mailbox: dados.mailbox?.trim() || 'INBOX',
            password: dados.password ?? '',
          });
          break;
        }
        case 'sincronizar-conta': {
          if (!id) throw new Error('Conta não selecionada.');
          const resumo = await cliente.sincronizarConta(id);
          estado.mensagem = {
            tipo: 'aviso',
            texto: `Sincronização concluída: ${resumo.fetched} lida(s), ${resumo.created} nova(s).`
              + (resumo.hasMore ? ' Há mais mensagens; sincronize novamente.' : ''),
          };
          await recarregar(estado.mensagem);
          return;
        }
        case 'gerenciar-leitores':
          estado.contaGerenciadaId = id || null;
          await recarregar();
          return;
        case 'fechar-leitores':
          estado.contaGerenciadaId = null;
          estado.dados.leitores = [];
          await recarregar();
          return;
        case 'adicionar-leitor': {
          if (!estado.contaGerenciadaId) throw new Error('Conta não selecionada.');
          const userId = dados.userId?.trim() ?? '';
          if (!userId) throw new Error('Informe o identificador do usuário.');
          await cliente.adicionarLeitor(estado.contaGerenciadaId, userId);
          break;
        }
        case 'remover-leitor': {
          if (!estado.contaGerenciadaId) throw new Error('Conta não selecionada.');
          await cliente.removerLeitor(estado.contaGerenciadaId, id);
          break;
        }
        case 'criar-etiqueta': {
          const regras = regrasDe(dados);
          await cliente.criarClassificacao({
            tipo: tipoDe(dados.tipo),
            nomeCurto: dados.nomeCurto ?? '',
            ...(dados.nomeExibicao?.trim()
              ? { nomeExibicao: dados.nomeExibicao.trim() }
              : {}),
            ...(Object.keys(regras).length ? { regras } : {}),
          });
          break;
        }
        case 'atualizar-etiqueta': {
          const classificacaoId = elemento.dataset.id
            ?? estado.classificacaoEditandoId
            ?? '';
          if (!classificacaoId) throw new Error('Etiqueta não selecionada.');
          await cliente.atualizarClassificacao(classificacaoId, {
            tipo: tipoDe(dados.tipo),
            nomeCurto: dados.nomeCurto ?? '',
            nomeExibicao: dados.nomeExibicao?.trim() || undefined,
            regras: regrasDe(dados),
            ativo: dados.ativo !== 'false',
          });
          estado.classificacaoEditandoId = null;
          break;
        }
        case 'anotar-mensagem': {
          const mensagemId = elemento.dataset.id ?? estado.mensagemId ?? '';
          if (!mensagemId) throw new Error('Mensagem não selecionada.');
          const classificationId = dados.classificationId?.trim();
          const etiqueta = dados.etiqueta?.trim();
          if (!classificationId && !etiqueta) {
            throw new Error('Informe uma classificação ou uma etiqueta manual.');
          }
          await cliente.anotarMensagem(mensagemId, {
            ...(classificationId ? { classificationId } : {}),
            ...(etiqueta ? { etiqueta } : {}),
          });
          break;
        }
        case 'baixar-eml': {
          if (!id) throw new Error('Mensagem não selecionada.');
          const blob = await cliente.obterMensagemCrua(id);
          const nome = estado.dados.detalhe?.mensagem.externalMessageId ?? id;
          baixarBlob(blob, `${nome}.eml`);
          return;
        }
        case 'baixar-anexo': {
          const mensagemId = elemento.dataset.id ?? estado.mensagemId ?? '';
          const anexoId = elemento.dataset.attachmentId ?? '';
          if (!mensagemId || !anexoId) throw new Error('Anexo não selecionado.');
          const blob = await cliente.obterAnexo(mensagemId, anexoId);
          const anexo = vazio(estado.dados.anexos)
            .find((item) => item.id === anexoId);
          baixarBlob(blob, anexo?.filename ?? 'anexo');
          return;
        }
        default:
          return;
      }
      await recarregar();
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
    // Botão de submit dentro de formulário é tratado pelo evento "submit";
    // botões de ação comuns (type="button") continuam funcionando no formulário.
    if (alvo instanceof HTMLButtonElement && alvo.type === 'submit' && alvo.closest('form')) {
      return;
    }
    const acao = alvo.dataset.action;
    if (!acao) return;
    void processar(acao, alvo);
  });

  return {
    iniciar: desenhar,
  };
}
