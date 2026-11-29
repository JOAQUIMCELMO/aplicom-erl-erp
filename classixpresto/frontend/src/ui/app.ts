import {
  criarClienteClassixpresto, type ClienteClassixpresto,
} from '../api/classixpresto.js';
import { ApiError, type FetchImpl } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  Adiantamento, Contadores, Despesa, EventoDespesa, Fechamento,
  LoteContabil, Politica, PreferenciaVisual,
} from '../types.js';
import { centavosDe } from './format.js';
import {
  renderAdiantamentosFechamento, renderExportacao, renderHomologacao,
  renderLogin, renderMfa, renderPoliticasDespesas, renderShell,
  renderVisaoGeral,
} from './render.js';

type Secao =
  | 'visao-geral' | 'politicas-despesas'
  | 'adiantamentos-fechamento' | 'exportacao' | 'homologacao';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

interface Dados {
  contadores?: Contadores;
  politicas?: Politica[];
  despesas?: Despesa[];
  adiantamentos?: Adiantamento[];
  fechamentos?: Fechamento[];
  lotes?: LoteContabil[];
  eventos?: EventoDespesa[];
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteClassixpresto | null;
  despesaSelecionada: string | null;
  dados: Dados;
  preferenciaVisual: PreferenciaVisual | null;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (classixprestoUrl: string, token: string) => ClienteClassixpresto;
  fetchImpl?: FetchImpl;
}

export interface Aplicacao {
  iniciar(): void;
}

const AVISO_FINAL =
  ' Nenhum documento foi validado e nenhum reembolso foi realizado.';

function campos(formulario: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(formulario).entries()].map(([chave, valor]) => [chave, String(valor)]),
  );
}

const MENSAGENS_ERRO: Record<string, string> = {
  PERIOD_CLOSED: 'O período já foi encerrado. Nada foi alterado.',
  SALDO_INSUFICIENTE: 'Não há saldo suficiente. Nada foi alterado.',
  CODE_CONFLICT: 'Este código já está registrado. Nada foi alterado.',
  INVALID_STATE: 'A operação não é permitida no estado atual do registro.',
  NOT_FOUND: 'Registro não encontrado. Nada foi alterado.',
  INVALID_REQUEST: 'Dados inválidos. Confira os campos informados; nada foi alterado.',
  UNAUTHORIZED: 'Sua sessão expirou. Entre novamente para continuar.',
  CONNECTOR_UNAVAILABLE: 'O serviço está temporariamente indisponível. Nada foi alterado.',
};

function textoDeErro(erro: unknown): string {
  if (erro instanceof ApiError) {
    return MENSAGENS_ERRO[erro.code] ?? 'Não foi possível concluir a solicitação. Nada foi alterado.';
  }
  return 'Não foi possível concluir a solicitação. Nada foi alterado.';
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

function numeroInteiro(valor: string | undefined): number {
  const centavos = centavosDe(valor);
  return Number.isNaN(centavos) ? Number.NaN : centavos;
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
    ) => criarClienteClassixpresto(url, token, dependencias.fetchImpl));

  const estado: Estado = {
    vista: 'login',
    secao: 'visao-geral',
    tokenPendente: null,
    cliente: null,
    despesaSelecionada: null,
    dados: {},
    preferenciaVisual: null,
  };

  function conteudo(): string {
    switch (estado.secao) {
      case 'visao-geral':
        return renderVisaoGeral(estado.dados.contadores ?? {
          despesas: 0, pendencias: 0, adiantamentos: 0, lotes: 0,
        });
      case 'politicas-despesas':
        return renderPoliticasDespesas(
          vazio(estado.dados.politicas),
          vazio(estado.dados.despesas),
          estado.despesaSelecionada ?? undefined,
          vazio(estado.dados.eventos),
        );
      case 'adiantamentos-fechamento':
        return renderAdiantamentosFechamento(
          vazio(estado.dados.adiantamentos),
          vazio(estado.dados.fechamentos),
        );
      case 'exportacao':
        return renderExportacao(vazio(estado.dados.lotes));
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
    const selecionada = estado.despesaSelecionada;

    switch (secao) {
      case 'visao-geral': {
        const [despesas, adiantamentos] = await Promise.all([
          cliente.listarDespesas(),
          cliente.listarAdiantamentos(),
        ]);
        estado.dados.despesas = despesas;
        estado.dados.adiantamentos = adiantamentos;
        estado.dados.contadores = {
          despesas: despesas.length,
          pendencias: despesas.filter((despesa) =>
            /^(pending|pending_approval|submitted|awaiting_approval)$/
              .test(despesa.status)).length,
          adiantamentos: adiantamentos.length,
          lotes: vazio(estado.dados.lotes).length,
        };
        break;
      }
      case 'politicas-despesas': {
        const [politicas, despesas] = await Promise.all([
          cliente.listarPoliticas(),
          cliente.listarDespesas(),
        ]);
        estado.dados.politicas = politicas;
        estado.dados.despesas = despesas;
        estado.dados.eventos = selecionada
          ? await cliente.listarEventos(selecionada)
          : [];
        break;
      }
      case 'adiantamentos-fechamento': {
        const [adiantamentos, fechamentos] = await Promise.all([
          cliente.listarAdiantamentos(),
          cliente.listarFechamentos(),
        ]);
        estado.dados.adiantamentos = adiantamentos;
        estado.dados.fechamentos = fechamentos;
        break;
      }
      case 'exportacao': {
        const locais = vazio(estado.dados.lotes);
        try {
          const remotas = await cliente.listarLotes();
          const porId = new Map(
            [...remotas, ...locais].map((lote) => [lote.id, lote]),
          );
          estado.dados.lotes = [...porId.values()];
        } catch {
          // O backend pode não listar lotes: os lotes gerados nesta sessão continuam visíveis.
          estado.dados.lotes = locais;
        }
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
    estado.cliente = clienteFactory(configuracao.classixprestoUrl, token);
    estado.tokenPendente = null;
    estado.vista = 'app';
    estado.secao = 'visao-geral';
    estado.despesaSelecionada = null;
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
      case 'selecionar-despesa': {
        estado.despesaSelecionada = id;
        await recarregar();
        return;
      }
      default:
        break;
    }

    if (!cliente) return;
    try {
      switch (acao) {
        case 'criar-politica': {
          await cliente.criarPolitica({
            category: dados.category ?? '',
            costCenter: dados.costCenter || undefined,
            maxAutoApproveCents: numeroInteiro(dados.maxAutoApproveCents),
            firstApprover: dados.firstApprover ?? '',
            secondApprover: dados.secondApprover ?? '',
            secondThresholdCents: numeroInteiro(dados.secondThresholdCents),
            recipientEmail: dados.recipientEmail ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: `Política de alçada cadastrada. Avisos de aprovação e rejeição usam email.send (demo determinística do Core).${AVISO_FINAL}`,
          });
          return;
        }
        case 'criar-despesa': {
          const amountCents = numeroInteiro(dados.amountCents);
          if (Number.isNaN(amountCents)) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Valor inválido: informe um valor em reais, com vírgula ou ponto decimal. Nenhuma despesa foi registrada.',
            };
            desenhar();
            return;
          }
          await cliente.criarDespesa({
            description: dados.description ?? '',
            amountCents,
            currency: dados.currency ?? 'BRL',
            category: dados.category ?? '',
            costCenter: dados.costCenter ?? '',
            spentAt: dados.spentAt ?? '',
            receiptKey: dados.receiptKey ?? '',
            ...(dados.advanceId ? { advanceId: dados.advanceId } : {}),
          });
          await recarregar({
            tipo: 'aviso',
            texto: `Despesa registrada como rascunho. Nenhum documento fiscal foi processado.${AVISO_FINAL}`,
          });
          return;
        }
        case 'submeter-despesa': {
          const submetida = await cliente.submeterDespesa(id, {
            actor: dados.actor ?? '',
          });
          const texto = submetida.status === 'approved'
            ? `Despesa aprovada automaticamente pela política de alçada. Notificação por email.send (demo determinística do Core).${AVISO_FINAL}`
            : `Despesa encaminhada para ${submetida.requiredApprover ?? 'aprovação'}. Nenhuma notificação de aprovação foi emitida.${AVISO_FINAL}`;
          await recarregar({ tipo: 'aviso', texto });
          return;
        }
        case 'aprovar-despesa': {
          const aprovada = await cliente.aprovarDespesa(id, {
            actor: dados.actor ?? '',
            parecer: dados.parecer || undefined,
          });
          const execucao = aprovada.execution_id
            ? ` Execução: ${aprovada.execution_id}.` : '';
          await recarregar({
            tipo: 'aviso',
            texto: `Despesa aprovada por ${aprovada.actor ?? dados.actor ?? ''}. Notificação registrada por email.send (demo determinística do Core).${execucao}${AVISO_FINAL}`,
          });
          return;
        }
        case 'rejeitar-despesa': {
          const rejeitada = await cliente.rejeitarDespesa(id, {
            actor: dados.actor ?? '',
            parecer: dados.parecer ?? '',
          });
          const execucao = rejeitada.execution_id
            ? ` Execução: ${rejeitada.execution_id}.` : '';
          await recarregar({
            tipo: 'aviso',
            texto: `Despesa rejeitada por ${rejeitada.actor ?? dados.actor ?? ''}. Notificação registrada por email.send (demo determinística do Core).${execucao}${AVISO_FINAL}`,
          });
          return;
        }
        case 'processar-documento': {
          const efeito = 'Nenhum documento foi validado. Nenhum reembolso foi realizado.';
          try {
            await cliente.processarDocumento(id);
            await recarregar({
              tipo: 'aviso',
              texto: `fiscal.document_process não está publicada: ${efeito}`,
            });
          } catch (erro) {
            const bloqueio = mensagemDeBloqueio(
              erro, 'fiscal.document_process', efeito,
            );
            await recarregar({
              tipo: bloqueio ? 'aviso' : 'erro',
              texto: bloqueio ?? textoDeErro(erro),
            });
          }
          return;
        }
        case 'reembolsar': {
          const efeito = 'Nenhum reembolso foi realizado. Nenhum documento foi validado.';
          try {
            await cliente.reembolsar(id);
            await recarregar({
              tipo: 'aviso',
              texto: `payment.refund não está publicada: ${efeito}`,
            });
          } catch (erro) {
            const bloqueio = mensagemDeBloqueio(erro, 'payment.refund', efeito);
            await recarregar({
              tipo: bloqueio ? 'aviso' : 'erro',
              texto: bloqueio ?? textoDeErro(erro),
            });
          }
          return;
        }
        case 'criar-adiantamento': {
          const amountCents = numeroInteiro(dados.amountCents);
          if (Number.isNaN(amountCents)) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Valor inválido: informe um valor em reais, com vírgula ou ponto decimal. Nenhum adiantamento foi registrado.',
            };
            desenhar();
            return;
          }
          await cliente.criarAdiantamento({
            collaboratorKey: dados.collaboratorKey ?? '',
            amountCents,
            currency: dados.currency ?? 'BRL',
          });
          await recarregar({
            tipo: 'aviso',
            texto: `Adiantamento registrado com saldo por colaborador.${AVISO_FINAL}`,
          });
          return;
        }
        case 'baixar-adiantamento': {
          await cliente.baixarAdiantamento(dados.despesaId ?? '', {
            advanceId: dados.advanceId ?? '',
            actor: dados.actor ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: `Baixa registrada na prestação de contas da despesa aprovada.${AVISO_FINAL}`,
          });
          return;
        }
        case 'criar-fechamento': {
          await cliente.criarFechamento({
            period: dados.period ?? '',
            closesAt: dados.closesAt ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: `Período registrado com data de corte. Lançamentos retroativos após o fechamento exigem reabertura justificada.${AVISO_FINAL}`,
          });
          return;
        }
        case 'fechar-periodo': {
          await cliente.fecharPeriodo(id, { actor: dados.actor ?? '' });
          await recarregar({
            tipo: 'aviso',
            texto: `Período encerrado. Lançamentos retroativos ficam bloqueados até reabertura justificada.${AVISO_FINAL}`,
          });
          return;
        }
        case 'reabrir-periodo': {
          await cliente.reabrirPeriodo(id, {
            actor: dados.actor ?? '',
            justification: dados.justification ?? '',
          });
          await recarregar({
            tipo: 'aviso',
            texto: `Período reaberto como exceção, com justificativa registrada.${AVISO_FINAL}`,
          });
          return;
        }
        case 'gerar-lote': {
          const lote = await cliente.gerarLote({ period: dados.period ?? '' });
          const locais = vazio(estado.dados.lotes)
            .filter((item) => item.id !== lote.id);
          estado.dados.lotes = [lote, ...locais];
          await recarregar({
            tipo: 'aviso',
            texto: `Lote contábil gerado somente com despesas aprovadas do período e do tenant atual. Nenhum dado de outro tenant foi exposto.${AVISO_FINAL}`,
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
