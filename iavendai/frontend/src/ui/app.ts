import {
  criarClienteIavendai, type ClienteIavendai,
} from '../api/iavendai.js';
import type { FetchImpl } from '../api/http.js';
import { criarCoreAuth, type CoreAuth } from '../auth/core-auth.js';
import {
  armazenamentoSessao, type ArmazenamentoToken,
} from '../auth/session.js';
import { lerConfig, type Configuracao } from '../config.js';
import type {
  Conciliacao, Conta, Contadores, ItemEstoque, Lancamento, LinhaExtrato,
  LocalEstoque, MovimentoEstoque, Periodo, PreferenciaVisual, Reclassificacao,
  RelatorioBalanco, RelatorioFluxo, RelatorioResultado, SaldoEstoque,
} from '../types.js';
import { centavosDe, quantidadeDe, textoDe } from './format.js';
import { validarLancamento } from './lancamentos.js';
import { IdentificadorInvalido, mensagemDeBloqueio, mensagemSegura } from './mensagens.js';
import {
  AVISO_FINAL, renderAviso, renderContas, renderErro, renderFechamento,
  renderHomologacao, renderLogin, renderMfa, renderShell, renderVisaoGeral,
  renderInventario,
} from './render.js';

type Secao =
  | 'visao-geral' | 'contas-lancamentos' | 'inventario' | 'fechamento'
  | 'homologacao';
type Vista = 'login' | 'mfa' | 'app';
type Mensagem = { tipo: 'erro' | 'aviso'; texto: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** O backend aceita UUID; texto livre da tela é recusado antes da requisição. */
function idOpcional(valor: string): string {
  const texto = valor.trim();
  if (!UUID.test(texto)) throw new IdentificadorInvalido();
  return texto;
}

interface Dados {
  contadores?: Contadores;
  contas?: Conta[];
  lancamentos?: Lancamento[];
  reclassificacoes?: Reclassificacao[];
  contaId?: string | null;
  lancamentoId?: string | null;
  itens?: ItemEstoque[];
  locais?: LocalEstoque[];
  saldos?: SaldoEstoque[];
  movimentacoes?: MovimentoEstoque[];
  periodos?: Periodo[];
  periodoId?: string | null;
  extratos?: LinhaExtrato[];
  conciliacoes?: Conciliacao[];
  balanco?: RelatorioBalanco;
  resultado?: RelatorioResultado;
  fluxo?: RelatorioFluxo;
}

interface Estado {
  vista: Vista;
  secao: Secao;
  mensagem?: Mensagem;
  tokenPendente: string | null;
  cliente: ClienteIavendai | null;
  dados: Dados;
  preferenciaVisual: PreferenciaVisual | null;
}

export interface Dependencias {
  configuracao?: Configuracao;
  coreAuth?: CoreAuth;
  armazenamento?: ArmazenamentoToken;
  clienteFactory?: (iavendaiUrl: string, token: string) => ClienteIavendai;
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

function vazio<T>(valor: readonly T[] | undefined): T[] {
  return valor ? [...valor] : [];
}

/** Leituras auxiliares nunca impedem a tela: o backend continua a autoridade. */
async function listaOuVazia<T>(promessa: Promise<T[]>): Promise<T[]> {
  try {
    return await promessa;
  } catch {
    return [];
  }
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
    ?? ((url: string, token: string) =>
      criarClienteIavendai(url, token, dependencias.fetchImpl));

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
          contas: 0, lancamentos: 0, itensEstoque: 0, periodos: 0,
        });
      case 'contas-lancamentos':
        return renderContas({
          contas: vazio(estado.dados.contas),
          lancamentos: vazio(estado.dados.lancamentos),
          reclassificacoes: vazio(estado.dados.reclassificacoes),
          contaSelecionada: vazio(estado.dados.contas).find(
            (conta) => conta.id === estado.dados.contaId,
          ),
          lancamentoSelecionado: vazio(estado.dados.lancamentos).find(
            (lancamento) => lancamento.id === estado.dados.lancamentoId,
          ),
        });
      case 'inventario':
        return renderInventario({
          itens: vazio(estado.dados.itens),
          locais: vazio(estado.dados.locais),
          saldos: vazio(estado.dados.saldos),
          movimentacoes: vazio(estado.dados.movimentacoes),
        });
      case 'fechamento':
        return renderFechamento({
          periodos: vazio(estado.dados.periodos),
          periodoSelecionado: vazio(estado.dados.periodos).find(
            (periodo) => periodo.id === estado.dados.periodoId,
          ),
          extratos: vazio(estado.dados.extratos),
          conciliacoes: vazio(estado.dados.conciliacoes),
          balanco: estado.dados.balanco,
          resultado: estado.dados.resultado,
          fluxo: estado.dados.fluxo,
        });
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
          estado.secao,
          conteudo(),
          estado.mensagem,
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
        const [contas, lancamentos, itens, periodos] = await Promise.all([
          listaOuVazia(cliente.listarContas()),
          listaOuVazia(cliente.listarLancamentos()),
          listaOuVazia(cliente.listarItensEstoque()),
          listaOuVazia(cliente.listarPeriodos()),
        ]);
        estado.dados.contas = contas;
        estado.dados.lancamentos = lancamentos;
        estado.dados.itens = itens;
        estado.dados.periodos = periodos;
        estado.dados.contadores = {
          contas: contas.length,
          lancamentos: lancamentos.length,
          itensEstoque: itens.length,
          periodos: periodos.length,
        };
        break;
      }
      case 'contas-lancamentos': {
        const [contas, lancamentos] = await Promise.all([
          listaOuVazia(cliente.listarContas()),
          listaOuVazia(cliente.listarLancamentos()),
        ]);
        estado.dados.contas = contas;
        estado.dados.lancamentos = lancamentos;
        estado.dados.reclassificacoes = estado.dados.contaId
          ? await listaOuVazia(cliente.listarReclassificacoes(estado.dados.contaId))
          : [];
        if (estado.dados.lancamentoId) {
          const lancamento = await listaOuVazia(
            cliente.buscarLancamento(estado.dados.lancamentoId).then((item) => [item]),
          );
          if (lancamento[0]) {
            const indice = estado.dados.lancamentos.findIndex(
              (item) => item.id === lancamento[0].id,
            );
            if (indice >= 0) estado.dados.lancamentos[indice] = lancamento[0];
          }
        }
        break;
      }
      case 'inventario': {
        const [itens, locais, saldos, movimentacoes] = await Promise.all([
          listaOuVazia(cliente.listarItensEstoque()),
          listaOuVazia(cliente.listarLocaisEstoque()),
          listaOuVazia(cliente.listarSaldos()),
          listaOuVazia(cliente.listarMovimentacoes()),
        ]);
        estado.dados.itens = itens;
        estado.dados.locais = locais;
        estado.dados.saldos = saldos;
        estado.dados.movimentacoes = movimentacoes;
        break;
      }
      case 'fechamento': {
        const [periodos, extratos, conciliacoes] = await Promise.all([
          listaOuVazia(cliente.listarPeriodos()),
          listaOuVazia(cliente.listarLinhasExtrato()),
          listaOuVazia(cliente.listarConciliacoes()),
        ]);
        estado.dados.periodos = periodos;
        estado.dados.extratos = extratos;
        estado.dados.conciliacoes = conciliacoes;
        if (estado.dados.periodoId) {
          const periodosDetalhados = await listaOuVazia(
            cliente.buscarPeriodo(estado.dados.periodoId).then((item) => [item]),
          );
          if (periodosDetalhados[0]) {
            const indice = estado.dados.periodos.findIndex(
              (item) => item.id === periodosDetalhados[0].id,
            );
            if (indice >= 0) estado.dados.periodos[indice] = periodosDetalhados[0];
          }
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
      estado.mensagem = { tipo: 'erro', texto: mensagemSegura(erro) };
    }
    desenhar();
  }

  async function carregarVisual(): Promise<void> {
    if (!estado.cliente) return;
    estado.preferenciaVisual = await estado.cliente.visualPreferences();
  }

  async function entrar(token: string): Promise<void> {
    armazenamento.salvar(token);
    estado.cliente = clienteFactory(configuracao.iavendaiUrl, token);
    estado.tokenPendente = null;
    estado.vista = 'app';
    estado.secao = 'visao-geral';
    estado.dados = {};
    await carregarVisual();
    await recarregar();
  }

  function avisar(mensagem: string): Promise<void> {
    return recarregar({ tipo: 'aviso', texto: `${mensagem}${AVISO_FINAL}` });
  }

  async function tentarCapacidadeBloqueada(
    acao: () => Promise<unknown>,
    capacidade: string,
    efeito: string,
  ): Promise<void> {
    try {
      await acao();
      await recarregar({
        tipo: 'aviso',
        texto: `Ação bloqueada com segurança: a capacidade ${capacidade} ainda não está publicada. ${efeito}`,
      });
    } catch (erro) {
      const bloqueio = mensagemDeBloqueio(erro, capacidade, efeito);
      await recarregar({
        tipo: bloqueio ? 'aviso' : 'erro',
        texto: bloqueio ?? mensagemSegura(erro),
      });
    }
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
          estado.mensagem = { tipo: 'erro', texto: mensagemSegura(erro) };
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
          estado.mensagem = { tipo: 'erro', texto: mensagemSegura(erro) };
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
          estado.mensagem = { tipo: 'erro', texto: mensagemSegura(erro) };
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
      case 'selecionar-conta': {
        estado.dados.contaId = id;
        await recarregar();
        return;
      }
      case 'selecionar-lancamento': {
        estado.dados.lancamentoId = id;
        await recarregar();
        return;
      }
      case 'selecionar-periodo': {
        estado.dados.periodoId = id;
        await recarregar();
        return;
      }
      default:
        break;
    }

    if (!cliente) return;
    try {
      switch (acao) {
        case 'criar-organizacao': {
          await cliente.criarOrganizacao({
            code: textoDe(dados.code), name: textoDe(dados.name),
          });
          await avisar('Organização cadastrada no backend do IAVENDAI.');
          return;
        }
        case 'criar-centro': {
          await cliente.criarCentroCusto({
            code: textoDe(dados.code),
            name: textoDe(dados.name),
            ...(dados.parentId ? { parentId: idOpcional(textoDe(dados.parentId)) } : {}),
          });
          await avisar('Centro de custo cadastrado.');
          return;
        }
        case 'criar-departamento': {
          await cliente.criarDepartamento({
            code: textoDe(dados.code),
            name: textoDe(dados.name),
            ...(dados.parentId ? { parentId: idOpcional(textoDe(dados.parentId)) } : {}),
          });
          await avisar('Departamento cadastrado.');
          return;
        }
        case 'criar-conta': {
          await cliente.criarConta({
            code: textoDe(dados.code),
            name: textoDe(dados.name),
            type: textoDe(dados.type),
            ...(dados.parentId ? { parentId: idOpcional(textoDe(dados.parentId)) } : {}),
          });
          await avisar('Conta cadastrada no plano de contas.');
          return;
        }
        case 'reclassificar': {
          await cliente.reclassificarConta(id, {
            newCode: textoDe(dados.newCode),
            actor: textoDe(dados.actor),
            ...(dados.validFrom ? { validFrom: textoDe(dados.validFrom) } : {}),
          });
          await avisar('Reclassificação registrada com histórico no backend.');
          return;
        }
        case 'criar-lancamento': {
          const validacao = validarLancamento(dados);
          if (!validacao.ok || !validacao.dados) {
            estado.mensagem = {
              tipo: 'erro',
              texto: validacao.mensagem ?? 'Lançamento inválido. Nada foi gravado.',
            };
            desenhar();
            return;
          }
          await cliente.criarLancamento(validacao.dados);
          await avisar('Lançamento balanceado registrado em uma única transação.');
          return;
        }
        case 'estornar': {
          await cliente.estornarLancamento(id, { actor: textoDe(dados.actor) });
          await avisar('Estorno registrado como lançamento compensatório.');
          return;
        }
        case 'criar-item': {
          const unitCostCents = centavosDe(dados.unitCostCents);
          if (Number.isNaN(unitCostCents)) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Custo unitário inválido. Informe o valor em reais. Nada foi gravado.',
            };
            desenhar();
            return;
          }
          await cliente.criarItemEstoque({
            sku: textoDe(dados.sku),
            description: textoDe(dados.description),
            unitCostCents,
          });
          await avisar('Item de estoque cadastrado.');
          return;
        }
        case 'criar-local': {
          await cliente.criarLocalEstoque({
            code: textoDe(dados.code), description: textoDe(dados.description),
          });
          await avisar('Local de estoque cadastrado.');
          return;
        }
        case 'registrar-movimento': {
          const quantity = quantidadeDe(dados.quantity);
          if (Number.isNaN(quantity)) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Quantidade inválida. Informe um número inteiro positivo. Nada foi registrado.',
            };
            desenhar();
            return;
          }
          await cliente.criarMovimentacao({
            itemId: textoDe(dados.itemId),
            locationId: textoDe(dados.locationId),
            kind: dados.kind === 'exit' || dados.kind === 'transfer'
              ? dados.kind : 'entry',
            quantity,
          });
          await avisar('Movimentação registrada pelo backend, sem saldo negativo.');
          return;
        }
        case 'criar-periodo': {
          await cliente.criarPeriodo({
            code: textoDe(dados.code),
            startsAt: textoDe(dados.startsAt),
            endsAt: textoDe(dados.endsAt),
          });
          await avisar('Período cadastrado com data de corte.');
          return;
        }
        case 'fechar-periodo': {
          const fechado = await cliente.fecharPeriodo(id);
          estado.dados.periodoId = id;
          const notificacao = Array.isArray(fechado.notifications)
            ? fechado.notifications[0] : undefined;
          const execucao = notificacao
            ? ` Execução: ${notificacao.executionId}. Rastro: ${notificacao.traceId}.`
            : '';
          await avisar(`Período fechado. Aviso via email.send (demo determinística do Core).${execucao}`);
          return;
        }
        case 'criar-extrato': {
          const amountCents = centavosDe(dados.amountCents);
          if (Number.isNaN(amountCents)) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Valor do extrato inválido. Informe reais com vírgula ou ponto decimal. Nada foi gravado.',
            };
            desenhar();
            return;
          }
          await cliente.criarLinhaExtrato({
            statementDate: textoDe(dados.statementDate),
            description: textoDe(dados.description),
            amountCents,
            externalReference: textoDe(dados.externalReference),
          });
          await avisar('Linha de extrato registrada no backend do IAVENDAI.');
          return;
        }
        case 'conciliar': {
          const statementLineId = textoDe(dados.statementLineId);
          const journalLineId = textoDe(dados.journalLineId);
          if (!statementLineId || !journalLineId) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Informe a linha de extrato e a linha contábil. Nada foi conciliado.',
            };
            desenhar();
            return;
          }
          await cliente.conciliar({ statementLineId, journalLineId });
          await avisar('Conciliação registrada; divergências ficam marcadas para revisão humana.');
          return;
        }
        case 'revisar': {
          const actor = textoDe(dados.actor);
          const note = textoDe(dados.note);
          if (!actor || !note) {
            estado.mensagem = {
              tipo: 'erro',
              texto: 'Informe o responsável e a nota da revisão. Nada foi alterado.',
            };
            desenhar();
            return;
          }
          await cliente.revisarConciliacao(id, { actor, note });
          await avisar('Revisão humana registrada na conciliação.');
          return;
        }
        case 'gerar-relatorios': {
          const [balanco, resultado, fluxo] = await Promise.all([
            cliente.relatorioBalanco(id),
            cliente.relatorioResultado(id),
            cliente.relatorioFluxo(id),
          ]);
          estado.dados.balanco = balanco;
          estado.dados.resultado = resultado;
          estado.dados.fluxo = fluxo;
          await avisar('Relatórios gerados a partir dos lançamentos do tenant.');
          return;
        }
        case 'tentar-emissao': {
          await tentarCapacidadeBloqueada(
            () => cliente.emitirDocumento({ journalEntryId: id }),
            'fiscal.document_process',
            'Nenhum documento fiscal foi emitido e nenhum status foi alterado.',
          );
          return;
        }
        case 'tentar-cobranca': {
          await tentarCapacidadeBloqueada(
            () => cliente.cobrar({}),
            'payment.charge',
            'Nenhuma cobrança foi realizada e nenhum saldo foi alterado.',
          );
          return;
        }
        default:
          return;
      }
    } catch (erro) {
      estado.mensagem = { tipo: 'erro', texto: mensagemSegura(erro) };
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

/** Reexportado para testes de mensagem segura sem acoplar ao render. */
export { renderAviso, renderErro };
