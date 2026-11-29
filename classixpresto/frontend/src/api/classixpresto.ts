import { requisitar, type FetchImpl } from './http.js';
import { BASE_API } from '../config.js';
import type {
  Adiantamento, Despesa, EventoDespesa, Fechamento, LoteContabil,
  Politica, PreferenciaVisual, ResultadoAprovacao, Saude,
} from '../types.js';

export interface ClienteClassixpresto {
  saude(): Promise<Saude>;
  listarPoliticas(): Promise<Politica[]>;
  criarPolitica(dados: {
    category: string;
    costCenter?: string;
    maxAutoApproveCents: number;
    firstApprover: string;
    secondApprover: string;
    secondThresholdCents: number;
    recipientEmail: string;
  }): Promise<Politica>;
  listarDespesas(): Promise<Despesa[]>;
  criarDespesa(dados: {
    description: string;
    amountCents: number;
    currency: string;
    category: string;
    costCenter: string;
    spentAt: string;
    receiptKey: string;
    advanceId?: string;
  }): Promise<Despesa>;
  buscarDespesa(id: string): Promise<Despesa>;
  submeterDespesa(id: string, dados: { actor: string }): Promise<Despesa>;
  /** Única capacidade executada de verdade: email.send, demo determinística do Core. */
  aprovarDespesa(
    id: string, dados: { actor: string; parecer?: string },
  ): Promise<ResultadoAprovacao>;
  rejeitarDespesa(
    id: string, dados: { actor: string; parecer: string },
  ): Promise<ResultadoAprovacao>;
  /** fiscal.document_process está A HOMOLOGAR: o backend bloqueia com 403. */
  processarDocumento(id: string): Promise<unknown>;
  /** payment.refund está A HOMOLOGAR: o backend bloqueia com 403. */
  reembolsar(id: string): Promise<unknown>;
  listarAdiantamentos(): Promise<Adiantamento[]>;
  criarAdiantamento(dados: {
    collaboratorKey: string;
    amountCents: number;
    currency: string;
  }): Promise<Adiantamento>;
  baixarAdiantamento(
    id: string, dados: { advanceId: string; actor: string },
  ): Promise<unknown>;
  listarFechamentos(): Promise<Fechamento[]>;
  criarFechamento(dados: { period: string; closesAt: string }): Promise<Fechamento>;
  fecharPeriodo(id: string, dados: { actor: string }): Promise<Fechamento>;
  reabrirPeriodo(
    id: string, dados: { actor: string; justification: string },
  ): Promise<Fechamento>;
  gerarLote(dados: { period: string }): Promise<LoteContabil>;
  listarLotes(): Promise<LoteContabil[]>;
  listarEventos(id: string): Promise<EventoDespesa[]>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
}

/** Todas as chamadas usam o token da pessoa; o tenant vem do token no Core. */
export function criarClienteClassixpresto(
  baseUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteClassixpresto {
  const chamar = <T>(
    path: string,
    body?: unknown,
    metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE',
  ): Promise<T> => requisitar<T>({
    baseUrl,
    path,
    method: metodo ?? (body === undefined ? 'GET' : 'POST'),
    body,
    token,
    fetchImpl,
  });

  const id = (valor: string): string => encodeURIComponent(valor);
  const base = BASE_API;
  const despesas = `${base}/expenses`;

  return {
    saude: () => chamar('/health'),
    listarPoliticas: () => chamar(`${base}/policies`),
    criarPolitica: (dados) => chamar(`${base}/policies`, dados),
    listarDespesas: () => chamar(despesas),
    criarDespesa: (dados) => chamar(despesas, dados),
    buscarDespesa: (despesaId) => chamar(`${despesas}/${id(despesaId)}`),
    submeterDespesa: (despesaId, dados) =>
      chamar(`${despesas}/${id(despesaId)}/submit`, dados),
    aprovarDespesa: (despesaId, dados) =>
      chamar(`${despesas}/${id(despesaId)}/approve`, dados),
    rejeitarDespesa: (despesaId, dados) =>
      chamar(`${despesas}/${id(despesaId)}/reject`, dados),
    processarDocumento: (despesaId) =>
      chamar(`${despesas}/${id(despesaId)}/process-document`, {}),
    reembolsar: (despesaId) =>
      chamar(`${despesas}/${id(despesaId)}/reimburse`, {}),
    listarAdiantamentos: () => chamar(`${base}/advances`),
    criarAdiantamento: (dados) => chamar(`${base}/advances`, dados),
    baixarAdiantamento: (despesaId, dados) =>
      chamar(`${despesas}/${id(despesaId)}/settle-advance`, dados),
    listarFechamentos: () => chamar(`${base}/closings`),
    criarFechamento: (dados) => chamar(`${base}/closings`, dados),
    fecharPeriodo: (fechamentoId, dados) =>
      chamar(`${base}/closings/${id(fechamentoId)}/close`, dados),
    reabrirPeriodo: (fechamentoId, dados) =>
      chamar(`${base}/closings/${id(fechamentoId)}/reopen`, dados),
    gerarLote: (dados) => chamar(`${base}/accounting-batches`, dados),
    listarLotes: () => chamar(`${base}/accounting-batches`),
    listarEventos: (despesaId) =>
      chamar(`${despesas}/${id(despesaId)}/events`),
    visualPreferences: () => chamar(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) => chamar(
      `${base}/visual-preferences`, dados, 'PUT',
    ),
  };
}
