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
  Campanha, Caixa, Contadores, Destinatario, DetalheCampanha,
  Dominio, PreferenciaVisual, Template,
} from '../types.js';
import {
  campanhaEnviada, dominioVerificado, templateAprovado,
} from './format.js';
import {
  renderCampanhas, renderCaixas, renderDetalheCampanha, renderDestinatarios,
  renderDominios, renderErro, renderLogin, renderMfa, renderShell,
  renderTemplates, renderVisaoGeral,
} from './render.js';

type Secao =
  | 'visao-geral' | 'caixas' | 'dominios' | 'templates'
  | 'campanhas' | 'destinatarios' | 'detalhe-campanha';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

interface Dados {
  contadores?: Contadores;
  caixas?: Caixa[];
  dominios?: Dominio[];
  templates?: Template[];
  campanhas?: Campanha[];
  detalhe?: DetalheCampanha;
  destinatarios?: Destinatario[];
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteClassixmail | null;
  campanhaId: string | null;
  destinatarioCampanhaId: string | null;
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

function destinatariosDe(texto: string): string[] {
  return texto
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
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
    secao: 'visao-geral',
    tokenPendente: null,
    cliente: null,
    campanhaId: null,
    destinatarioCampanhaId: null,
    dados: {},
    preferenciaVisual: null,
  };

  function conteudo(): string {
    switch (estado.secao) {
      case 'visao-geral':
        return renderVisaoGeral(estado.dados.contadores ?? {
          caixas: 0,
          dominiosVerificados: 0,
          templatesAprovados: 0,
          campanhasEnviadas: 0,
        });
      case 'caixas':
        return renderCaixas(vazio(estado.dados.caixas));
      case 'dominios':
        return renderDominios(vazio(estado.dados.dominios));
      case 'templates':
        return renderTemplates(vazio(estado.dados.templates));
      case 'campanhas':
        return renderCampanhas(
          vazio(estado.dados.campanhas),
          vazio(estado.dados.caixas),
          vazio(estado.dados.dominios).filter(dominioVerificado),
          vazio(estado.dados.templates).filter(templateAprovado),
        );
      case 'destinatarios':
        return renderDestinatarios(
          vazio(estado.dados.destinatarios),
          vazio(estado.dados.campanhas),
          estado.destinatarioCampanhaId ?? '',
        );
      case 'detalhe-campanha':
        return estado.dados.detalhe
          ? renderDetalheCampanha(estado.dados.detalhe)
          : renderErro('Campanha não encontrada.');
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
    switch (secao) {
      case 'visao-geral': {
        const [caixas, dominios, templates, campanhas] = await Promise.all([
          cliente.listarCaixas(), cliente.listarDominios(),
          cliente.listarTemplates(), cliente.listarCampanhas(),
        ]);
        estado.dados.contadores = {
          caixas: caixas.length,
          dominiosVerificados: dominios.filter(dominioVerificado).length,
          templatesAprovados: templates.filter(templateAprovado).length,
          campanhasEnviadas: campanhas.filter(campanhaEnviada).length,
        };
        break;
      }
      case 'caixas':
        estado.dados.caixas = await cliente.listarCaixas();
        break;
      case 'dominios':
        estado.dados.dominios = await cliente.listarDominios();
        break;
      case 'templates':
        estado.dados.templates = await cliente.listarTemplates();
        break;
      case 'campanhas': {
        const [campanhas, caixas, dominios, templates] = await Promise.all([
          cliente.listarCampanhas(), cliente.listarCaixas(),
          cliente.listarDominios(), cliente.listarTemplates(),
        ]);
        estado.dados.campanhas = campanhas;
        estado.dados.caixas = caixas;
        estado.dados.dominios = dominios;
        estado.dados.templates = templates;
        break;
      }
      case 'destinatarios': {
        const campanhas = estado.dados.campanhas ?? await cliente.listarCampanhas();
        estado.dados.campanhas = campanhas;
        const selecionada = estado.destinatarioCampanhaId ?? campanhas[0]?.id ?? '';
        estado.destinatarioCampanhaId = selecionada || null;
        estado.dados.destinatarios = selecionada
          ? await cliente.listarDestinatarios(selecionada)
          : [];
        break;
      }
      case 'detalhe-campanha': {
        const campanhaId = estado.campanhaId;
        if (!campanhaId) throw new Error('Campanha não selecionada.');
        const [campanha, envios] = await Promise.all([
          cliente.buscarCampanha(campanhaId), cliente.listarEnvios(campanhaId),
        ]);
        estado.dados.detalhe = { campanha, envios };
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
    estado.secao = 'visao-geral';
    estado.dados = {};
    await carregarVisual();
    await recarregar();
  }

  async function processar(acao: string, elemento: HTMLElement): Promise<void> {
    const formulario = elemento instanceof HTMLFormElement
      ? elemento
      : elemento.closest('form');
    const dados = formulario ? campos(formulario) : {};
    const id = elemento.dataset.id ?? estado.campanhaId ?? '';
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
        estado.campanhaId = null;
        estado.destinatarioCampanhaId = null;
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
        estado.secao = 'campanhas';
        await recarregar();
        return;
      case 'detalhar-campanha':
        estado.campanhaId = id;
        estado.secao = 'detalhe-campanha';
        await recarregar();
        return;
      case 'ver-destinatarios':
        estado.destinatarioCampanhaId = id;
        estado.secao = 'destinatarios';
        await recarregar();
        return;
      default:
        break;
    }

    if (!cliente) return;
    try {
      switch (acao) {
        case 'criar-caixa':
          await cliente.criarCaixa({
            name: dados.name ?? '',
            address: dados.address ?? '',
          });
          break;
        case 'criar-dominio':
          await cliente.criarDominio({ domain: dados.domain ?? '' });
          break;
        case 'verificar-dominio':
          await cliente.verificarDominio(id, {
            actor: dados.actor ?? '',
            evidence: dados.evidence ?? '',
          });
          break;
        case 'criar-template':
          await cliente.criarTemplate({
            name: dados.name ?? '',
            subject: dados.subject ?? '',
            body: dados.body ?? '',
          });
          break;
        case 'aprovar-template':
          await cliente.aprovarTemplate(id, {
            actor: dados.actor ?? 'aprovador',
          });
          break;
        case 'criar-campanha': {
          const criada = await cliente.criarCampanha({
            name: dados.name ?? '',
            mailboxId: dados.mailboxId ?? '',
            domainId: dados.domainId ?? '',
            templateId: dados.templateId ?? '',
            recipients: destinatariosDe(dados.recipients ?? ''),
          });
          estado.campanhaId = criada.id;
          break;
        }
        case 'agendar-campanha':
          await cliente.agendarCampanha(id);
          break;
        case 'enviar-campanha': {
          const resultado = await cliente.enviarCampanha(id);
          const execucoes = resultado.executions.map((item) => item.execution_id);
          await recarregar({
            tipo: 'aviso',
            texto: `Envio concluído: ${resultado.enviados} enviado(s), ${resultado.ignorados} ignorado(s). Execuções: ${execucoes.join(', ') || 'nenhuma'}.`,
          });
          return;
        }
        case 'listar-destinatarios':
          estado.destinatarioCampanhaId = dados.campaignId || null;
          break;
        case 'opt-out':
          await cliente.marcarOptOut(id);
          break;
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
