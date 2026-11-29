import { requisitar, type FetchImpl } from './http.js';
import { BASE_API } from '../config.js';
import type {
  CentroCusto, Conciliacao, Conta, Departamento, ItemEstoque, Lancamento,
  LinhaExtrato, LinhaLancamento, LocalEstoque, MovimentoEstoque,
  NotificacaoFechamento, Organizacao, Periodo, PreferenciaVisual,
  Reclassificacao, RelatorioBalanco, RelatorioFluxo, RelatorioResultado,
  SaldoEstoque, Saude, TipoMovimento,
} from '../types.js';

export interface DadosEstrutura {
  code: string;
  name: string;
  parentId?: string | null;
}

export interface DadosConta {
  code: string;
  name: string;
  type: string;
  parentId?: string | null;
}

export interface DadosReclassificacao {
  newCode: string;
  actor: string;
  validFrom?: string;
}

export interface DadosLancamento {
  entryDate?: string;
  description: string;
  lines: LinhaLancamento[];
  periodId?: string;
}

export interface DadosMovimento {
  itemId: string;
  locationId: string;
  kind: TipoMovimento;
  quantity: number;
}

export interface DadosExtrato {
  statementDate: string;
  description: string;
  amountCents: number;
  externalReference: string;
}

export interface DadosConciliacao {
  statementLineId: string;
  journalLineId: string;
}

export interface DadosRevisao {
  actor: string;
  note: string;
}

export interface DadosPeriodo {
  code: string;
  startsAt: string;
  endsAt: string;
}

/** Resultado do fechamento: o aviso é devolvido pelo backend, nunca inferido. */
export interface ResultadoFechamento extends Periodo {
  notifications: NotificacaoFechamento[];
}

/** Todas as chamadas usam o token da pessoa; o tenant vem do token no Core. */
export interface ClienteIavendai {
  saude(): Promise<Saude>;
  listarOrganizacoes(): Promise<Organizacao[]>;
  criarOrganizacao(dados: { code: string; name: string }): Promise<Organizacao>;
  listarCentrosCusto(): Promise<CentroCusto[]>;
  criarCentroCusto(dados: DadosEstrutura): Promise<CentroCusto>;
  listarDepartamentos(): Promise<Departamento[]>;
  criarDepartamento(dados: DadosEstrutura): Promise<Departamento>;
  listarContas(): Promise<Conta[]>;
  buscarConta(id: string): Promise<Conta>;
  criarConta(dados: DadosConta): Promise<Conta>;
  listarReclassificacoes(id: string): Promise<Reclassificacao[]>;
  reclassificarConta(id: string, dados: DadosReclassificacao): Promise<Reclassificacao>;
  listarLancamentos(): Promise<Lancamento[]>;
  buscarLancamento(id: string): Promise<Lancamento>;
  criarLancamento(dados: DadosLancamento): Promise<Lancamento>;
  estornarLancamento(id: string, dados: { actor: string }): Promise<Lancamento>;
  listarItensEstoque(): Promise<ItemEstoque[]>;
  criarItemEstoque(dados: {
    sku: string; description: string; unitCostCents: number;
  }): Promise<ItemEstoque>;
  listarLocaisEstoque(): Promise<LocalEstoque[]>;
  criarLocalEstoque(dados: { code: string; description: string }): Promise<LocalEstoque>;
  listarMovimentacoes(): Promise<MovimentoEstoque[]>;
  criarMovimentacao(dados: DadosMovimento): Promise<MovimentoEstoque>;
  listarSaldos(): Promise<SaldoEstoque[]>;
  listarLinhasExtrato(): Promise<LinhaExtrato[]>;
  criarLinhaExtrato(dados: DadosExtrato): Promise<LinhaExtrato>;
  listarConciliacoes(): Promise<Conciliacao[]>;
  conciliar(dados: DadosConciliacao): Promise<Conciliacao>;
  revisarConciliacao(id: string, dados: DadosRevisao): Promise<Conciliacao>;
  listarPeriodos(): Promise<Periodo[]>;
  buscarPeriodo(id: string): Promise<Periodo>;
  criarPeriodo(dados: DadosPeriodo): Promise<Periodo>;
  fecharPeriodo(id: string): Promise<ResultadoFechamento>;
  relatorioBalanco(periodId: string): Promise<RelatorioBalanco>;
  relatorioResultado(periodId: string): Promise<RelatorioResultado>;
  relatorioFluxo(periodId: string): Promise<RelatorioFluxo>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
  /** fiscal.document_process está A HOMOLOGAR: o backend nega com 403. */
  emitirDocumento(dados: { journalEntryId?: string }): Promise<unknown>;
  /** payment.charge está A HOMOLOGAR: o backend nega com 403. */
  cobrar(dados: { statementLineId?: string }): Promise<unknown>;
}

export function criarClienteIavendai(
  baseUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteIavendai {
  const obter = <T>(path: string): Promise<T> =>
    requisitar<T>({ baseUrl, path, token, fetchImpl });
  const enviar = <T>(path: string, body: unknown = {}): Promise<T> =>
    requisitar<T>({ baseUrl, path, method: 'POST', body, token, fetchImpl });

  const id = (valor: string): string => encodeURIComponent(valor);
  const base = BASE_API;
  const contas = `${base}/accounts`;
  const lancamentos = `${base}/journal-entries`;
  const itens = `${base}/inventory-items`;
  const locais = `${base}/inventory-locations`;
  const extrato = `${base}/statement-lines`;
  const conciliacoes = `${base}/reconciliations`;
  const periodos = `${base}/periods`;

  return {
    saude: () => obter('/health'),
    listarOrganizacoes: () => obter(`${base}/organizations`),
    criarOrganizacao: (dados) => enviar(`${base}/organizations`, dados),
    listarCentrosCusto: () => obter(`${base}/cost-centers`),
    criarCentroCusto: (dados) => enviar(`${base}/cost-centers`, dados),
    listarDepartamentos: () => obter(`${base}/departments`),
    criarDepartamento: (dados) => enviar(`${base}/departments`, dados),
    listarContas: () => obter(contas),
    buscarConta: (contaId) => obter(`${contas}/${id(contaId)}`),
    criarConta: (dados) => enviar(contas, dados),
    listarReclassificacoes: (contaId) =>
      obter(`${contas}/${id(contaId)}/reclassifications`),
    reclassificarConta: (contaId, dados) =>
      enviar(`${contas}/${id(contaId)}/reclassify`, dados),
    listarLancamentos: () => obter(lancamentos),
    buscarLancamento: (lancamentoId) => obter(`${lancamentos}/${id(lancamentoId)}`),
    criarLancamento: (dados) => enviar(lancamentos, dados),
    estornarLancamento: (lancamentoId, dados) =>
      enviar(`${lancamentos}/${id(lancamentoId)}/reverse`, dados),
    listarItensEstoque: () => obter(itens),
    criarItemEstoque: (dados) => enviar(itens, dados),
    listarLocaisEstoque: () => obter(locais),
    criarLocalEstoque: (dados) => enviar(locais, dados),
    listarMovimentacoes: () => obter(`${base}/inventory-movements`),
    criarMovimentacao: (dados) => enviar(`${base}/inventory-movements`, dados),
    listarSaldos: () => obter(`${base}/inventory-balances`),
    listarLinhasExtrato: () => obter(extrato),
    criarLinhaExtrato: (dados) => enviar(extrato, dados),
    listarConciliacoes: () => obter(conciliacoes),
    conciliar: (dados) => enviar(conciliacoes, dados),
    revisarConciliacao: (conciliacaoId, dados) =>
      enviar(`${conciliacoes}/${id(conciliacaoId)}/review`, dados),
    listarPeriodos: () => obter(periodos),
    buscarPeriodo: (periodoId) => obter(`${periodos}/${id(periodoId)}`),
    criarPeriodo: (dados) => enviar(periodos, dados),
    fecharPeriodo: (periodoId) => enviar(`${periodos}/${id(periodoId)}/close`),
    relatorioBalanco: (periodoId) =>
      obter(`${base}/reports/balance-sheet?periodId=${id(periodoId)}`),
    relatorioResultado: (periodoId) =>
      obter(`${base}/reports/income-statement?periodId=${id(periodoId)}`),
    relatorioFluxo: (periodoId) =>
      obter(`${base}/reports/cash-flow?periodId=${id(periodoId)}`),
    visualPreferences: () => obter(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) => requisitar<PreferenciaVisual>({
      baseUrl,
      path: `${base}/visual-preferences`,
      method: 'PUT',
      body: dados,
      token,
      fetchImpl,
    }),
    emitirDocumento: (dados) => enviar(`${base}/fiscal-documents`, dados),
    cobrar: (dados) => enviar(`${base}/payments/charge`, dados),
  };
}
