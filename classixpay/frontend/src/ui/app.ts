import {
  criarClienteClassixpay, type ClienteClassixpay,
} from '../api/classixpay.js';
import { ApiError, type FetchImpl } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  Assinatura, Cobranca, CicloAssinatura, Contadores, Disputa,
  PreferenciaVisual, Reembolso, Revisao,
} from '../types.js';
import {
  centavosDe, formatarMoeda, valorReembolsoValido,
} from './format.js';
import {
  renderAssinaturas, renderCobrancas, renderConciliacao, renderDisputas,
  renderLogin, renderMfa, renderReembolsos, renderShell, renderVisaoGeral,
} from './render.js';

type Secao =
  | 'visao-geral' | 'cobrancas' | 'assinaturas'
  | 'reembolsos' | 'conciliacao' | 'disputas';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

interface Dados {
  contadores?: Contadores;
  cobrancas?: Cobranca[];
  assinaturas?: Assinatura[];
  reembolsos?: Reembolso[];
  revisoes?: Revisao[];
  disputas?: Disputa[];
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteClassixpay | null;
  dados: Dados;
  preferenciaVisual: PreferenciaVisual | null;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (classixpayUrl: string, token: string) => ClienteClassixpay;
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

/** CA-PAY-006: bloqueio de capacidade vira mensagem segura, sem código do fornecedor. */
function mensagemDeBloqueio(erro: unknown, capacidade: string): string | null {
  if (erro instanceof ApiError
    && erro.status === 403
    && erro.code === 'CAPABILITY_NOT_PUBLISHED') {
    return `Ação bloqueada com segurança: a capacidade ${capacidade} ainda não está publicada. Nenhum pagamento foi confirmado.`;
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
    ) => criarClienteClassixpay(url, token, dependencias.fetchImpl));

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
          cobrancas: 0, assinaturas: 0, reembolsos: 0, disputas: 0,
        });
      case 'cobrancas':
        return renderCobrancas(vazio(estado.dados.cobrancas));
      case 'assinaturas':
        return renderAssinaturas(vazio(estado.dados.assinaturas));
      case 'reembolsos':
        return renderReembolsos(
          vazio(estado.dados.reembolsos), vazio(estado.dados.cobrancas),
        );
      case 'conciliacao':
        return renderConciliacao(
          vazio(estado.dados.revisoes), vazio(estado.dados.cobrancas),
        );
      case 'disputas':
        return renderDisputas(
          vazio(estado.dados.disputas), vazio(estado.dados.cobrancas),
        );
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
        const [cobrancas, assinaturas, reembolsos, disputas] = await Promise.all([
          cliente.listarCobrancas(), cliente.listarAssinaturas(),
          cliente.listarReembolsos(), cliente.listarDisputas(),
        ]);
        estado.dados.contadores = {
          cobrancas: cobrancas.length,
          assinaturas: assinaturas.length,
          reembolsos: reembolsos.length,
          disputas: disputas.length,
        };
        break;
      }
      case 'cobrancas':
        estado.dados.cobrancas = await cliente.listarCobrancas();
        break;
      case 'assinaturas':
        estado.dados.assinaturas = await cliente.listarAssinaturas();
        break;
      case 'reembolsos': {
        const [reembolsos, cobrancas] = await Promise.all([
          cliente.listarReembolsos(), cliente.listarCobrancas(),
        ]);
        estado.dados.reembolsos = reembolsos;
        estado.dados.cobrancas = cobrancas;
        break;
      }
      case 'conciliacao': {
        const [revisoes, cobrancas] = await Promise.all([
          cliente.listarRevisoes(), cliente.listarCobrancas(),
        ]);
        estado.dados.revisoes = revisoes;
        estado.dados.cobrancas = cobrancas;
        break;
      }
      case 'disputas': {
        const [disputas, cobrancas] = await Promise.all([
          cliente.listarDisputas(), cliente.listarCobrancas(),
        ]);
        estado.dados.disputas = disputas;
        estado.dados.cobrancas = cobrancas;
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
    estado.cliente = clienteFactory(configuracao.classixpayUrl, token);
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
        case 'criar-cobranca':
          await cliente.criarCobranca({
            orderReference: dados.orderReference ?? '',
            amountCents: centavosDe(dados.amountCents ?? ''),
            currency: dados.currency ?? 'BRL',
            dueDate: dados.dueDate ?? '',
            customerEmail: dados.customerEmail ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: 'Cobrança registrada como pendente de homologação. Nenhum pagamento foi confirmado.',
          });
          return;
        case 'autorizar-cobranca': {
          try {
            await cliente.autorizarCobranca(id);
            await recarregar({
              tipo: 'aviso',
              texto: 'Autorização indisponível: nenhum pagamento foi confirmado.',
            });
          } catch (erro) {
            const bloqueio = mensagemDeBloqueio(erro, 'payment.charge');
            await recarregar({
              tipo: bloqueio ? 'aviso' : 'erro',
              texto: bloqueio ?? textoDeErro(erro),
            });
          }
          return;
        }
        case 'notificar-cobranca': {
          const resultado = await cliente.notificarCobranca(id, {
            message: dados.message || undefined,
          });
          await recarregar({
            tipo: 'aviso',
            texto: `Aviso registrado por email.send (demo determinística do Core). Execução: ${resultado.execution_id}. Nenhuma confirmação de pagamento.`,
          });
          return;
        }
        case 'criar-assinatura':
          await cliente.criarAssinatura({
            name: dados.name ?? '',
            amountCents: centavosDe(dados.amountCents ?? ''),
            currency: dados.currency ?? 'BRL',
            cycle: (dados.cycle ?? 'monthly') as CicloAssinatura,
          });
          break;
        case 'pausar-assinatura':
          await cliente.pausarAssinatura(id, { actor: dados.actor ?? '' });
          break;
        case 'cancelar-assinatura':
          await cliente.cancelarAssinatura(id, { actor: dados.actor ?? '' });
          break;
        case 'renovar-assinatura':
          await cliente.renovarAssinatura(id, { actor: dados.actor ?? '' });
          break;
        case 'criar-reembolso': {
          const valor = centavosDe(dados.amountCents ?? '');
          const cobranca = vazio(estado.dados.cobrancas)
            .find((item) => item.id === dados.chargeId);
          if (!cobranca || !valorReembolsoValido(valor, cobranca.amountCents)) {
            estado.mensagem = {
              tipo: 'erro',
              texto: `Valor inválido: o reembolso não pode ultrapassar ${formatarMoeda(cobranca?.amountCents, cobranca?.currency)} da cobrança. Nenhuma solicitação foi enviada.`,
            };
            desenhar();
            return;
          }
          await cliente.criarReembolso({
            chargeId: dados.chargeId ?? '',
            amountCents: valor,
            actor: dados.actor ?? '',
            reason: dados.reason ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: 'Reembolso registrado como pendente de homologação. Nenhum estorno foi executado.',
          });
          return;
        }
        case 'autorizar-reembolso': {
          try {
            await cliente.autorizarReembolso(id);
            await recarregar({
              tipo: 'aviso',
              texto: 'Autorização indisponível: nenhum estorno foi executado.',
            });
          } catch (erro) {
            const bloqueio = mensagemDeBloqueio(erro, 'payment.refund');
            await recarregar({
              tipo: bloqueio ? 'aviso' : 'erro',
              texto: bloqueio ?? textoDeErro(erro),
            });
          }
          return;
        }
        case 'criar-extrato':
          await cliente.criarExtrato({
            chargeId: dados.chargeId ?? '',
            externalId: dados.externalId ?? '',
            amountCents: centavosDe(dados.amountCents ?? ''),
            currency: dados.currency ?? 'BRL',
            occurredAt: dados.occurredAt ?? '',
          });
          break;
        case 'executar-conciliacao': {
          const resultado = await cliente.executarConciliacao();
          await recarregar({
            tipo: 'aviso',
            texto: `Conciliação interna concluída: ${resultado.analisados} analisado(s), ${resultado.divergencias} divergência(s). Nenhum pagamento foi confirmado.`,
          });
          return;
        }
        case 'criar-disputa':
          await cliente.criarDisputa({
            chargeId: dados.chargeId ?? '',
            reason: dados.reason ?? '',
            evidence: dados.evidence ?? '',
            responsible: dados.responsible ?? '',
            deadline: dados.deadline ?? '',
          });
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
