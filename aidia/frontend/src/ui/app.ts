import { criarClienteAidia, type ClienteAidia } from '../api/cliente.js';
import { criarCoreAuth, type CoreAuth, type FetchImpl } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  Assinatura, Cota, ModelosPublicados, PainelEvals,
  PainelFinops, PainelLimites, PainelProtocolos, Plano, Relatorio,
} from '../types.js';
import {
  renderConsumo, renderEvals, renderFinops, renderHomologacao, renderLimites,
  renderLogin, renderMfa, renderPlanos, renderProtocolos, renderShell,
  type Mensagem, type Secao, type Vista,
} from './render.js';

interface Dados {
  planos?: Plano[];
  assinatura?: Assinatura | null;
  modelos?: ModelosPublicados;
  relatorio?: Relatorio;
  cotas?: Cota[];
  finops?: PainelFinops;
  evals?: PainelEvals;
  limites?: PainelLimites;
  protocolos?: PainelProtocolos;
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteAidia | null;
  dados: Dados;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (aidiaUrl: string, token: string) => ClienteAidia;
  fetchImpl?: FetchImpl;
}

export interface Aplicacao { iniciar(): void }

function campos(formulario: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(formulario).entries()].map(([chave, valor]) => [chave, String(valor)]),
  );
}

function periodo() {
  const fim = new Date();
  const inicio = new Date(fim.getTime() - 30 * 86_400_000);
  return { de: inicio.toISOString(), ate: fim.toISOString() };
}

export function criarApp(root: HTMLElement, dependencias: Dependencias = {}): Aplicacao {
  const configuracao = dependencias.configuracao ?? lerConfig();
  const armazenamento = dependencias.armazenamento ?? armazenamentoSessao();
  const coreAuth = dependencias.coreAuth
    ?? criarCoreAuth(configuracao.coreUrl, dependencias.fetchImpl);
  const clienteFactory = dependencias.clienteFactory
    ?? ((url: string, token: string) =>
      criarClienteAidia(url, token, dependencias.fetchImpl));

  const estado: Estado = {
    vista: 'login',
    secao: 'planos',
    tokenPendente: null,
    cliente: null,
    dados: {},
  };
  const tokenSalvo = armazenamento.ler();
  if (tokenSalvo) {
    estado.cliente = clienteFactory(configuracao.aidiaUrl, tokenSalvo);
    estado.vista = 'app';
  }

  function conteudo(): string {
    switch (estado.secao) {
      case 'planos':
        return renderPlanos(estado.dados.planos ?? [], estado.dados.assinatura ?? null);
      case 'consumo':
        return renderConsumo(estado.dados.relatorio ?? null, estado.dados.cotas ?? []);
      case 'finops':
        return renderFinops(estado.dados.finops ?? null);
      case 'evals':
        return renderEvals(estado.dados.evals ?? null);
      case 'limites':
        return renderLimites(estado.dados.limites ?? null);
      case 'homologacao':
        return renderHomologacao(estado.dados.modelos ?? null);
      case 'protocolos':
        return renderProtocolos(estado.dados.protocolos ?? null);
    }
  }

  function restaurarFoco(anterior: HTMLElement | null): void {
    const alerta = root.querySelector<HTMLElement>('[role="alert"]');
    let equivalente: HTMLElement | null = null;
    if (anterior && !alerta) {
      const partes = ['data-form', 'data-secao', 'data-assinar', 'data-sair']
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
        : renderShell(estado.secao, conteudo(), estado.mensagem);
    restaurarFoco(anterior);
  }

  async function carregarSegura(secao: Secao): Promise<void> {
    const cliente = estado.cliente;
    if (!cliente) return;
    try {
      if (secao === 'planos') {
        const [planos, assinatura] = await Promise.all([
          cliente.listarPlanos(), cliente.obterAssinatura(),
        ]);
        estado.dados.planos = planos;
        estado.dados.assinatura = assinatura;
      } else if (secao === 'consumo') {
        const { de, ate } = periodo();
        const [relatorio, cotas] = await Promise.all([
          cliente.relatorio(de, ate),
          estado.dados.assinatura
            ? cliente.listarCotas(estado.dados.assinatura.id)
            : Promise.resolve([]),
        ]);
        estado.dados.relatorio = relatorio;
        estado.dados.cotas = cotas;
      } else if (secao === 'finops') {
        estado.dados.finops = await cliente.finopsSemanal();
      } else if (secao === 'evals') {
        const { de, ate } = periodo();
        estado.dados.evals = await cliente.evals(de, ate);
      } else if (secao === 'limites') {
        estado.dados.limites = await cliente.limites();
      } else if (secao === 'protocolos') {
        estado.dados.protocolos = await cliente.protocolos();
      } else {
        estado.dados.modelos = await cliente.listarModelos();
      }
      estado.mensagem = undefined;
    } catch (erro) {
      estado.mensagem = {
        tipo: 'erro',
        texto: erro instanceof Error ? erro.message : 'Não foi possível carregar os dados.',
      };
    }
    desenhar();
  }

  async function entrar(formulario: HTMLFormElement): Promise<void> {
    const dados = campos(formulario);
    try {
      const resposta = await coreAuth.login(dados.email ?? '', dados.senha ?? '', dados.tenant ?? '');
      if (resposta.mfaRequired) {
        estado.tokenPendente = resposta.accessToken;
        estado.vista = 'mfa';
        estado.mensagem = undefined;
      } else {
        armazenamento.salvar(resposta.accessToken);
        estado.cliente = clienteFactory(configuracao.aidiaUrl, resposta.accessToken);
        estado.vista = 'app';
        estado.mensagem = undefined;
      }
    } catch (erro) {
      estado.mensagem = {
        tipo: 'erro', texto: erro instanceof Error ? erro.message : 'Falha na autenticação.',
      };
    }
    desenhar();
    if (estado.vista === 'app') await carregar(estado.secao);
  }

  async function confirmarMfa(formulario: HTMLFormElement): Promise<void> {
    const dados = campos(formulario);
    if (!estado.tokenPendente) return;
    try {
      const token = await coreAuth.verificarMfa(estado.tokenPendente, dados.codigo ?? '');
      armazenamento.salvar(token);
      estado.cliente = clienteFactory(configuracao.aidiaUrl, token);
      estado.tokenPendente = null;
      estado.vista = 'app';
      estado.mensagem = undefined;
    } catch (erro) {
      estado.mensagem = {
        tipo: 'erro', texto: erro instanceof Error ? erro.message : 'Código inválido.',
      };
    }
    desenhar();
    if (estado.vista === 'app') await carregar(estado.secao);
  }

  async function assinar(planoId: string): Promise<void> {
    const cliente = estado.cliente;
    if (!cliente) return;
    try {
      estado.dados.assinatura = await cliente.assinar(planoId, true);
      estado.mensagem = { tipo: 'aviso', texto: 'Assinatura aplicada com efeito imediato.' };
    } catch (erro) {
      estado.mensagem = {
        tipo: 'erro', texto: erro instanceof Error ? erro.message : 'Não foi possível assinar.',
      };
    }
    await carregar('planos');
  }

  async function salvarLimite(formulario: HTMLFormElement): Promise<void> {
    const cliente = estado.cliente;
    if (!cliente) return;
    const dados = campos(formulario);
    const monthlyBudgetCents = Number(dados.monthly_budget_cents);
    const alertPct = Number(dados.alert_pct);
    const acao = dados.on_limit_action;
    if (
      !Number.isSafeInteger(monthlyBudgetCents) || monthlyBudgetCents < 1
      || !Number.isSafeInteger(alertPct) || alertPct < 1 || alertPct > 100
      || (acao !== 'block' && acao !== 'degrade_to_economy')
    ) {
      estado.mensagem = { tipo: 'erro', texto: 'Limite mensal inválido.' };
      desenhar();
      return;
    }
    try {
      await cliente.definirLimite({ monthlyBudgetCents, alertPct, onLimitAction: acao });
      await carregar('limites');
      estado.mensagem = {
        tipo: 'aviso', texto: 'Limite mensal salvo para o tenant autenticado.',
      };
      desenhar();
    } catch (erro) {
      estado.mensagem = {
        tipo: 'erro',
        texto: erro instanceof Error ? erro.message : 'Não foi possível salvar o limite.',
      };
      desenhar();
    }
  }

  async function carregar(secao: Secao): Promise<void> {
    estado.secao = secao;
    await carregarSegura(secao);
  }

  function instalarEventos(): void {
    root.addEventListener('submit', (evento) => {
      const formulario = (evento.target as HTMLElement).closest('form[data-form]');
      if (!formulario) return;
      evento.preventDefault();
      const tipo = formulario.getAttribute('data-form');
      if (tipo === 'login') void entrar(formulario as HTMLFormElement);
      if (tipo === 'mfa') void confirmarMfa(formulario as HTMLFormElement);
      if (tipo === 'limite') void salvarLimite(formulario as HTMLFormElement);
    });

    root.addEventListener('click', (evento) => {
      const alvo = evento.target as HTMLElement;
      const secao = alvo.closest<HTMLElement>('[data-secao]')?.dataset.secao as Secao | undefined;
      if (secao) {
        void carregar(secao);
        return;
      }
      const planoId = alvo.closest<HTMLElement>('[data-assinar]')?.dataset.assinar;
      if (planoId) {
        void assinar(planoId);
        return;
      }
      if (alvo.closest('[data-sair]')) {
        armazenamento.limpar();
        estado.cliente = null;
        estado.vista = 'login';
        estado.dados = {};
        estado.mensagem = undefined;
        desenhar();
      }
    });
  }

  return {
    iniciar() {
      instalarEventos();
      desenhar();
      if (estado.vista === 'app') void carregar(estado.secao);
    },
  };
}
