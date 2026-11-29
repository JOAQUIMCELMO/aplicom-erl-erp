import {
  criarClienteConvens, type ClienteConvens,
} from '../api/convens.js';
import { ApiError, type FetchImpl } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  Contato, Contadores, Conversa, DetalheConversa, ItemCatalogo, Pedido,
  PreferenciaVisual,
} from '../types.js';
import {
  centavosDe, itensPedidoValidos, quantidadeDe,
} from './format.js';
import {
  renderCatalogo, renderContatos, renderConversas, renderIntegracoes,
  renderLogin, renderMfa, renderPedidos, renderShell, renderVisaoGeral,
} from './render.js';

type Secao =
  | 'visao-geral' | 'contatos' | 'conversas'
  | 'catalogo' | 'pedidos' | 'integracoes';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

interface Dados {
  contadores?: Contadores;
  contatos?: Contato[];
  conversas?: Conversa[];
  conversaSelecionada?: string;
  detalhe?: DetalheConversa;
  itens?: ItemCatalogo[];
  pedidos?: Pedido[];
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteConvens | null;
  dados: Dados;
  preferenciaVisual: PreferenciaVisual | null;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (convensUrl: string, token: string) => ClienteConvens;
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
    ) => criarClienteConvens(url, token, dependencias.fetchImpl));

  const estado: Estado = {
    vista: 'login',
    secao: 'visao-geral',
    tokenPendente: null,
    cliente: null,
    dados: {},
    preferenciaVisual: null,
  };

  function conteudo(): string {
    switch (estado.secao) {
      case 'visao-geral':
        return renderVisaoGeral(estado.dados.contadores ?? {
          contatos: 0, conversasAbertas: 0, pedidos: 0, itensCatalogo: 0,
        });
      case 'contatos':
        return renderContatos(vazio(estado.dados.contatos));
      case 'conversas':
        return renderConversas(
          vazio(estado.dados.conversas),
          vazio(estado.dados.contatos),
          estado.dados.detalhe,
        );
      case 'catalogo':
        return renderCatalogo(vazio(estado.dados.itens));
      case 'pedidos':
        return renderPedidos(
          vazio(estado.dados.pedidos),
          vazio(estado.dados.conversas),
          vazio(estado.dados.itens),
        );
      case 'integracoes':
        return renderIntegracoes();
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
        const [contatos, conversas, pedidos, itens] = await Promise.all([
          cliente.listarContatos(), cliente.listarConversas(),
          cliente.listarPedidos(), cliente.listarItensCatalogo(),
        ]);
        estado.dados.contadores = {
          contatos: contatos.length,
          conversasAbertas: conversas.filter((conversa) =>
            conversa.status === 'aberta').length,
          pedidos: pedidos.length,
          itensCatalogo: itens.length,
        };
        break;
      }
      case 'contatos':
        estado.dados.contatos = await cliente.listarContatos();
        break;
      case 'conversas': {
        const [conversas, contatos] = await Promise.all([
          cliente.listarConversas(), cliente.listarContatos(),
        ]);
        estado.dados.conversas = conversas;
        estado.dados.contatos = contatos;
        const conversaId = estado.dados.conversaSelecionada;
        if (conversaId) {
          const [conversa, eventos, tags, mensagens] = await Promise.all([
            cliente.buscarConversa(conversaId),
            cliente.listarEventosConversa(conversaId),
            cliente.listarTags(conversaId),
            cliente.listarMensagens(conversaId),
          ]);
          estado.dados.detalhe = { conversa, eventos, tags, mensagens };
        }
        break;
      }
      case 'catalogo':
        estado.dados.itens = await cliente.listarItensCatalogo();
        break;
      case 'pedidos': {
        const [pedidos, conversas, itens] = await Promise.all([
          cliente.listarPedidos(), cliente.listarConversas(),
          cliente.listarItensCatalogo(),
        ]);
        estado.dados.pedidos = pedidos;
        estado.dados.conversas = conversas;
        estado.dados.itens = itens;
        break;
      }
      case 'integracoes':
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
    estado.cliente = clienteFactory(configuracao.convensUrl, token);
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
            phone: dados.phone ?? '',
            tipo: (dados.tipo ?? 'cliente') as 'cliente' | 'empresa_compradora',
            origem: dados.origem ?? '',
            consentimento: dados.consentimento === 'true',
          });
          await recarregar({
            tipo: 'aviso',
            texto: 'Contato cadastrado com consentimento explícito. Nenhuma mensagem externa foi enviada.',
          });
          return;
        case 'anonimizar-contato':
          await cliente.anonimizarContato(id, { actor: dados.actor ?? '' });
          await recarregar({
            tipo: 'aviso',
            texto: 'Contato anonimizado conforme LGPD. Nenhuma mensagem externa foi enviada.',
          });
          return;
        case 'vincular-oportunidade':
          await cliente.vincularOportunidade(id, {
            oportunidadeRef: dados.oportunidadeRef ?? '',
            actor: dados.actor ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: 'Oportunidade vinculada como metadado declarativo. Nenhuma chamada ao RCAFácil foi feita.',
          });
          return;
        case 'criar-conversa':
          await cliente.criarConversa({
            contactId: dados.contactId ?? '',
            channel: (dados.channel ?? 'whatsapp') as 'whatsapp' | 'email',
            assunto: dados.assunto ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: 'Conversa registrada. Nenhuma mensagem externa foi enviada.',
          });
          return;
        case 'abrir-conversa':
          estado.dados.conversaSelecionada = id;
          estado.dados.detalhe = { eventos: [], tags: [], mensagens: [] };
          await recarregar();
          return;
        case 'atribuir-conversa':
          await cliente.atribuirConversa(id, {
            operator: dados.operator ?? '',
            actor: dados.actor ?? '',
          });
          break;
        case 'encerrar-conversa':
          await cliente.encerrarConversa(id, { actor: dados.actor ?? '' });
          break;
        case 'registrar-tag':
          await cliente.adicionarTag(id, {
            tag: dados.tag ?? '',
            actor: dados.actor ?? '',
          });
          break;
        case 'registrar-mensagem':
          await cliente.registrarMensagem(id, {
            body: dados.body ?? '',
            actor: dados.actor ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: 'Mensagem recebida registrada. Nenhuma mensagem externa foi entregue.',
          });
          return;
        case 'enviar-whatsapp': {
          const efeito = 'Nenhuma mensagem externa foi entregue.';
          try {
            await cliente.enviarWhatsapp(id, { message: dados.message ?? '' });
            await recarregar({
              tipo: 'aviso',
              texto: `Envio não publicado: ${efeito}`,
            });
          } catch (erro) {
            const bloqueio = mensagemDeBloqueio(erro, 'whatsapp.send', efeito);
            await recarregar({
              tipo: bloqueio ? 'aviso' : 'erro',
              texto: bloqueio ?? textoDeErro(erro),
            });
          }
          return;
        }
        case 'notificar-email': {
          const resultado = await cliente.notificarEmail(id, {
            message: dados.message || undefined,
          });
          await recarregar({
            tipo: 'aviso',
            texto: `Aviso registrado por email.send (demo determinística do Core). Execução: ${resultado.execution_id}. Rastro: ${resultado.trace_id}. Nenhuma mensagem externa por WhatsApp foi entregue.`,
          });
          return;
        }
        case 'criar-item-catalogo':
          await cliente.criarItemCatalogo({
            sku: dados.sku ?? '',
            name: dados.name ?? '',
            amountCents: centavosDe(dados.amountCents ?? ''),
            currency: dados.currency ?? 'BRL',
            available: dados.available === 'true',
          });
          break;
        case 'alternar-disponibilidade':
          await cliente.alternarDisponibilidade(id, {
            available: dados.available === 'true',
            actor: dados.actor ?? '',
          });
          break;
        case 'criar-pedido': {
          const quantidade = quantidadeDe(dados.quantity ?? '');
          const itens = [{ sku: dados.sku ?? '', quantity: quantidade }];
          if (!itensPedidoValidos(itens)) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Quantidade inválida: informe um número inteiro maior que zero e selecione um item disponível no catálogo. Nenhuma solicitação foi enviada.',
            };
            desenhar();
            return;
          }
          await cliente.criarPedido({
            conversationId: dados.conversationId ?? '',
            items: itens,
            actor: dados.actor ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: 'Pedido registrado como pendente de homologação. Nenhum pagamento foi confirmado.',
          });
          return;
        }
        case 'cobrar-pedido': {
          const efeito = 'Nenhum pagamento foi confirmado.';
          try {
            await cliente.cobrarPedido(id);
            await recarregar({
              tipo: 'aviso',
              texto: `Cobrança não publicada: ${efeito}`,
            });
          } catch (erro) {
            const bloqueio = mensagemDeBloqueio(erro, 'payment.charge', efeito);
            await recarregar({
              tipo: bloqueio ? 'aviso' : 'erro',
              texto: bloqueio ?? textoDeErro(erro),
            });
          }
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
