import { criarClienteRcafacil, type ClienteRcafacil } from '../api/rcafacil.js';
import { ApiError, type FetchImpl } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  Atividade, Comissao, Contato, Etapa, HistoricoEtapa,
  Meta, Oportunidade, PreferenciaVisual, Previsao, Proposta,
} from '../types.js';
import {
  renderContatos, renderComissoes, renderDetalhe, renderErro,
  renderLogin, renderMfa, renderMetas, renderOportunidades,
  renderShell, renderVisaoGeral, type DetalheDados,
} from './render.js';
import { ambienteParaCss } from './paletas.js';

type Secao = 'visao-geral' | 'contatos' | 'oportunidades' | 'detalhe' | 'metas' | 'comissoes';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

interface Dados {
  previsao?: Previsao;
  metas?: Meta[];
  contatos?: Contato[];
  oportunidades?: Oportunidade[];
  detalhe?: DetalheDados;
  comissoes?: Comissao[];
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteRcafacil | null;
  detalheId: string | null;
  dados: Dados;
  preferenciaVisual: PreferenciaVisual | null;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (rcafacilUrl: string, token: string) => ClienteRcafacil;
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

export function criarApp(
  root: HTMLElement,
  dependencias: Dependencias = {},
): Aplicacao {
  const configuracao = dependencias.configuracao ?? lerConfig();
  const armazenamento = dependencias.armazenamento ?? armazenamentoSessao();
  const coreAuth = dependencias.coreAuth
    ?? criarCoreAuth(configuracao.coreUrl, dependencias.fetchImpl);
  const clienteFactory = dependencias.clienteFactory
    ?? ((url: string, token: string) => criarClienteRcafacil(url, token, dependencias.fetchImpl));

  const estado: Estado = {
    vista: 'login',
    secao: 'visao-geral',
    tokenPendente: null,
    cliente: null,
    detalheId: null,
    dados: {},
    preferenciaVisual: null,
  };

  function conteudo(): string {
    switch (estado.secao) {
      case 'visao-geral':
        return renderVisaoGeral(
          estado.dados.previsao ?? { por_etapa: [], total_cents: 0 },
          vazio(estado.dados.metas),
        );
      case 'contatos':
        return renderContatos(vazio(estado.dados.contatos));
      case 'oportunidades':
        return renderOportunidades(
          vazio(estado.dados.oportunidades),
          vazio(estado.dados.contatos),
        );
      case 'detalhe':
        return estado.dados.detalhe
          ? renderDetalhe(estado.dados.detalhe)
          : renderErro('Oportunidade não encontrada.');
      case 'metas':
        return renderMetas(vazio(estado.dados.metas));
      case 'comissoes':
        return renderComissoes(vazio(estado.dados.comissoes));
    }
  }

  function aplicarAtributosVisuais(): void {
    const casca = root.firstElementChild;
    if (!casca) return;
    if (estado.preferenciaVisual?.ambiente) {
      const ambiente = estado.preferenciaVisual.ambiente;
      casca.setAttribute('data-apc-ambiente', ambienteParaCss(ambiente));
      if (ambiente !== ambienteParaCss(ambiente)) {
        casca.setAttribute('data-apc-paleta', ambiente);
      } else {
        casca.removeAttribute('data-apc-paleta');
      }
      casca.setAttribute('data-apc-modo', estado.preferenciaVisual.modo);
    } else {
      casca.removeAttribute('data-apc-ambiente');
      casca.removeAttribute('data-apc-modo');
      casca.removeAttribute('data-apc-paleta');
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
        : renderShell(estado.secao, conteudo(), estado.mensagem, estado.preferenciaVisual ?? undefined);
    aplicarAtributosVisuais();
    restaurarFoco(anterior);
  }

  async function carregar(secao: Secao): Promise<void> {
    const cliente = estado.cliente;
    if (!cliente) return;
    switch (secao) {
      case 'visao-geral': {
        const [previsao, metas] = await Promise.all([
          cliente.previsao(), cliente.listarMetas(),
        ]);
        estado.dados.previsao = previsao;
        estado.dados.metas = metas;
        break;
      }
      case 'contatos':
        estado.dados.contatos = await cliente.listarContatos();
        break;
      case 'oportunidades': {
        const [oportunidades, contatos] = await Promise.all([
          cliente.listarOportunidades(), cliente.listarContatos(),
        ]);
        estado.dados.oportunidades = oportunidades;
        estado.dados.contatos = contatos;
        break;
      }
      case 'detalhe': {
        const id = estado.detalheId;
        if (!id) throw new Error('Oportunidade não selecionada.');
        const [oportunidade, historico, atividades, propostas] = await Promise.all([
          cliente.buscarOportunidade(id),
          cliente.historicoEtapas(id),
          cliente.listarAtividades(id),
          cliente.listarPropostas(id),
        ]);
        estado.dados.detalhe = { oportunidade, historico, atividades, propostas };
        break;
      }
      case 'metas':
        estado.dados.metas = await cliente.listarMetas();
        break;
      case 'comissoes':
        estado.dados.comissoes = await cliente.listarComissoes();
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
    estado.cliente = clienteFactory(configuracao.rcafacilUrl, token);
    estado.tokenPendente = null;
    estado.vista = 'app';
    estado.secao = 'visao-geral';
    await carregarVisual();
    await recarregar();
  }

  async function processar(acao: string, elemento: HTMLElement): Promise<void> {
    const formulario = elemento instanceof HTMLFormElement
      ? elemento
      : elemento.closest('form');
    const dados = formulario ? campos(formulario) : {};
    const id = elemento.dataset.id ?? estado.detalheId ?? '';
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
      case 'voltar':
        estado.secao = 'oportunidades';
        await recarregar();
        return;
      case 'detalhar':
        estado.detalheId = id;
        estado.secao = 'detalhe';
        await recarregar();
        return;
      default:
        break;
    }

    if (!cliente) return;
    try {
      switch (acao) {
        case 'criar-contato':
          await cliente.criarContato({
            name: dados.name ?? '',
            email: dados.email ?? '',
            kind: dados.kind === 'organization' ? 'organization' : 'person',
          });
          break;
        case 'criar-oportunidade': {
          const criada = await cliente.criarOportunidade({
            contactId: dados.contactId ?? '',
            title: dados.title ?? '',
            amountCents: Number(dados.amountCents),
            stage: (dados.stage ?? 'prospecting') as Etapa,
            probability: Number(dados.probability),
            ownerId: dados.ownerId ?? '',
          });
          estado.detalheId = criada.id;
          estado.secao = 'detalhe';
          break;
        }
        case 'mover-etapa':
          await cliente.moverEtapa(id, {
            toStage: (dados.toStage ?? 'prospecting') as Etapa,
            actor: dados.actor ?? '',
            reason: dados.reason ?? '',
          });
          break;
        case 'criar-atividade': {
          const atividade: Parameters<ClienteRcafacil['criarAtividade']>[1] = {
            kind: dados.kind === 'meeting' || dados.kind === 'task'
              ? dados.kind
              : 'call',
            description: dados.description ?? '',
          };
          if (dados.dueAt) atividade.dueAt = `${dados.dueAt}:00Z`;
          await cliente.criarAtividade(id, atividade);
          break;
        }
        case 'concluir-atividade':
          await cliente.concluirAtividade(id);
          break;
        case 'criar-proposta':
          await cliente.criarProposta(id, dados.content ?? '');
          break;
        case 'proposta-submeter':
          await cliente.submeterProposta(id);
          break;
        case 'proposta-aprovar':
          await cliente.aprovarProposta(id, dados.actor || 'gerente');
          break;
        case 'proposta-rejeitar':
          await cliente.rejeitarProposta(id);
          break;
        case 'proposta-enviar': {
          const envio = await cliente.enviarProposta(id);
          await recarregar({
            tipo: 'aviso',
            texto: `Proposta enviada pelo Core. Execução ${envio.execution_id}; rastro ${envio.trace_id}.`,
          });
          return;
        }
        case 'criar-meta':
          await cliente.criarMeta({
            ownerId: dados.ownerId ?? '',
            periodStart: dados.periodStart ?? '',
            periodEnd: dados.periodEnd ?? '',
            targetCents: Number(dados.targetCents),
          });
          break;
        case 'calcular-comissoes': {
          const resultado = await cliente.calcularComissoes(Number(dados.rateBps));
          await recarregar({
            tipo: 'aviso',
            texto: `${resultado.criadas} comissão(ões) calculada(s).`,
          });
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
    if (alvo.closest('form')) return;
    const acao = alvo.dataset.action;
    if (!acao) return;
    void processar(acao, alvo);
  });

  return {
    iniciar: desenhar,
  };
}
