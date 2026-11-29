import {
  requisitar, type FetchImpl,
} from './http.js';
import type {
  Atividade, Comissao, Contato, EnvioProposta, Etapa, HistoricoEtapa,
  Meta, Oportunidade, PreferenciaVisual, Previsao, Proposta,
} from '../types.js';

export interface ClienteRcafacil {
  listarContatos(): Promise<Contato[]>;
  criarContato(dados: {
    name: string; email: string; kind: 'person' | 'organization';
  }): Promise<Contato>;
  listarOportunidades(stage?: Etapa): Promise<Oportunidade[]>;
  buscarOportunidade(id: string): Promise<Oportunidade>;
  criarOportunidade(dados: {
    contactId: string; title: string; amountCents: number;
    stage: Etapa; probability: number; ownerId: string;
  }): Promise<Oportunidade>;
  moverEtapa(id: string, dados: {
    toStage: Etapa; actor: string; reason: string;
  }): Promise<Oportunidade>;
  historicoEtapas(id: string): Promise<HistoricoEtapa[]>;
  listarAtividades(id: string): Promise<Atividade[]>;
  criarAtividade(id: string, dados: {
    kind: 'call' | 'meeting' | 'task'; description: string; dueAt?: string;
  }): Promise<Atividade>;
  concluirAtividade(id: string): Promise<Atividade>;
  criarProposta(id: string, content: string): Promise<Proposta>;
  listarPropostas(id: string): Promise<Proposta[]>;
  submeterProposta(id: string): Promise<Proposta>;
  aprovarProposta(id: string, actor: string): Promise<Proposta>;
  rejeitarProposta(id: string): Promise<Proposta>;
  enviarProposta(id: string): Promise<EnvioProposta>;
  previsao(): Promise<Previsao>;
  criarMeta(dados: {
    ownerId: string; periodStart: string; periodEnd: string; targetCents: number;
  }): Promise<Meta>;
  listarMetas(): Promise<Meta[]>;
  calcularComissoes(rateBps: number): Promise<{ criadas: number; comissoes: Comissao[] }>;
  listarComissoes(): Promise<Comissao[]>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
}

/** Todas as chamadas usam o token da pessoa; o tenant vem do token no Core. */
export function criarClienteRcafacil(
  baseUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteRcafacil {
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

  const base = '/api/v1/rcafacil';
  return {
    listarContatos: () => chamar(`${base}/contacts`),
    criarContato: (dados) => chamar(`${base}/contacts`, dados),
    listarOportunidades: (stage) => chamar(
      stage ? `${base}/opportunities?stage=${encodeURIComponent(stage)}` : `${base}/opportunities`,
    ),
    buscarOportunidade: (id) => chamar(`${base}/opportunities/${id}`),
    criarOportunidade: (dados) => chamar(`${base}/opportunities`, dados),
    moverEtapa: (id, dados) => chamar(`${base}/opportunities/${id}/move`, dados),
    historicoEtapas: (id) => chamar(`${base}/opportunities/${id}/history`),
    listarAtividades: (id) => chamar(`${base}/opportunities/${id}/activities`),
    criarAtividade: (id, dados) => chamar(`${base}/opportunities/${id}/activities`, dados),
    concluirAtividade: (id) => chamar(`${base}/activities/${id}/complete`, {}),
    criarProposta: (id, content) => chamar(`${base}/opportunities/${id}/proposals`, { content }),
    listarPropostas: (id) => chamar(`${base}/opportunities/${id}/proposals`),
    submeterProposta: (id) => chamar(`${base}/proposals/${id}/submit`, {}),
    aprovarProposta: (id, actor) => chamar(`${base}/proposals/${id}/approve`, { actor }),
    rejeitarProposta: (id) => chamar(`${base}/proposals/${id}/reject`, {}),
    enviarProposta: (id) => chamar(`${base}/proposals/${id}/send`, {}),
    previsao: () => chamar(`${base}/forecast`),
    criarMeta: (dados) => chamar(`${base}/goals`, dados),
    listarMetas: () => chamar(`${base}/goals`),
    calcularComissoes: (rateBps) => chamar(`${base}/commissions/calculate`, { rateBps }),
    listarComissoes: () => chamar(`${base}/commissions`),
    visualPreferences: () => chamar(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) => chamar(
      `${base}/visual-preferences`, dados, 'PUT',
    ),
  };
}
