import { requisitar, type FetchImpl } from './http.js';
import { BASE_API } from '../config.js';
import type {
  Assinatura, Cobranca, CicloAssinatura, Disputa, Extrato, PreferenciaVisual,
  Reembolso, ResultadoConciliacao, ResultadoNotificacao, Revisao, Saude,
} from '../types.js';

export interface ClienteClassixpay {
  saude(): Promise<Saude>;
  listarCobrancas(): Promise<Cobranca[]>;
  criarCobranca(dados: {
    orderReference: string;
    amountCents: number;
    currency: string;
    dueDate: string;
    customerEmail: string;
  }): Promise<Cobranca>;
  buscarCobranca(id: string): Promise<Cobranca>;
  autorizarCobranca(id: string): Promise<Cobranca>;
  notificarCobranca(
    id: string, dados: { message?: string },
  ): Promise<ResultadoNotificacao>;
  listarAssinaturas(): Promise<Assinatura[]>;
  criarAssinatura(dados: {
    name: string;
    amountCents: number;
    currency: string;
    cycle: CicloAssinatura;
  }): Promise<Assinatura>;
  pausarAssinatura(id: string, dados: { actor: string }): Promise<Assinatura>;
  cancelarAssinatura(id: string, dados: { actor: string }): Promise<Assinatura>;
  renovarAssinatura(id: string, dados: { actor: string }): Promise<Assinatura>;
  listarReembolsos(): Promise<Reembolso[]>;
  criarReembolso(dados: {
    chargeId: string;
    amountCents: number;
    actor: string;
    reason: string;
  }): Promise<Reembolso>;
  autorizarReembolso(id: string): Promise<Reembolso>;
  criarExtrato(dados: Extrato): Promise<Extrato>;
  executarConciliacao(): Promise<ResultadoConciliacao>;
  listarRevisoes(): Promise<Revisao[]>;
  listarDisputas(): Promise<Disputa[]>;
  criarDisputa(dados: {
    chargeId: string;
    reason: string;
    evidence: string;
    responsible: string;
    deadline: string;
  }): Promise<Disputa>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
}

/** Todas as chamadas usam o token da pessoa; o tenant vem do token no Core. */
export function criarClienteClassixpay(
  baseUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteClassixpay {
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

  return {
    saude: () => chamar('/health'),
    listarCobrancas: () => chamar(`${base}/charges`),
    criarCobranca: (dados) => chamar(`${base}/charges`, dados),
    buscarCobranca: (cobrancaId) =>
      chamar(`${base}/charges/${id(cobrancaId)}`),
    autorizarCobranca: (cobrancaId) =>
      chamar(`${base}/charges/${id(cobrancaId)}/authorize`, {}),
    notificarCobranca: (cobrancaId, dados) =>
      chamar(`${base}/charges/${id(cobrancaId)}/notify`, dados),
    listarAssinaturas: () => chamar(`${base}/subscriptions`),
    criarAssinatura: (dados) => chamar(`${base}/subscriptions`, dados),
    pausarAssinatura: (assinaturaId, dados) =>
      chamar(`${base}/subscriptions/${id(assinaturaId)}/pause`, dados),
    cancelarAssinatura: (assinaturaId, dados) =>
      chamar(`${base}/subscriptions/${id(assinaturaId)}/cancel`, dados),
    renovarAssinatura: (assinaturaId, dados) =>
      chamar(`${base}/subscriptions/${id(assinaturaId)}/renew`, dados),
    listarReembolsos: () => chamar(`${base}/refunds`),
    criarReembolso: (dados) => chamar(`${base}/refunds`, dados),
    autorizarReembolso: (reembolsoId) =>
      chamar(`${base}/refunds/${id(reembolsoId)}/authorize`, {}),
    criarExtrato: (dados) => chamar(`${base}/statements`, dados),
    executarConciliacao: () => chamar(`${base}/reconciliation`, {}),
    listarRevisoes: () => chamar(`${base}/reconciliation/reviews`),
    listarDisputas: () => chamar(`${base}/disputes`),
    criarDisputa: (dados) => chamar(`${base}/disputes`, dados),
    visualPreferences: () => chamar(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) => chamar(
      `${base}/visual-preferences`, dados, 'PUT',
    ),
  };
}
