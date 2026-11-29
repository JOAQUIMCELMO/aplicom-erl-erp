import {
  requisitar, type FetchImpl,
} from './http.js';
import { BASE_API } from '../config.js';
import type {
  Campanha, Caixa, Destinatario, Dominio, Envio, PreferenciaVisual,
  ResultadoEnvio, Saude, Template,
} from '../types.js';

export interface ClienteClassixmail {
  saude(): Promise<Saude>;
  listarCaixas(): Promise<Caixa[]>;
  criarCaixa(dados: { name: string; address: string }): Promise<Caixa>;
  listarDominios(): Promise<Dominio[]>;
  criarDominio(dados: { domain: string }): Promise<Dominio>;
  verificarDominio(
    id: string, dados: { actor: string; evidence: string },
  ): Promise<Dominio>;
  listarTemplates(): Promise<Template[]>;
  criarTemplate(dados: {
    name: string; subject: string; body: string;
  }): Promise<Template>;
  aprovarTemplate(id: string, dados: { actor: string }): Promise<Template>;
  listarCampanhas(): Promise<Campanha[]>;
  criarCampanha(dados: {
    name: string;
    mailboxId: string;
    domainId: string;
    templateId: string;
    recipients: string[];
  }): Promise<Campanha>;
  buscarCampanha(id: string): Promise<Campanha>;
  listarEnvios(id: string): Promise<Envio[]>;
  agendarCampanha(id: string): Promise<Campanha>;
  enviarCampanha(id: string): Promise<ResultadoEnvio>;
  listarDestinatarios(campaignId: string): Promise<Destinatario[]>;
  marcarOptOut(id: string): Promise<Destinatario>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
}

/** Todas as chamadas usam o token da pessoa; o tenant vem do token no Core. */
export function criarClienteClassixmail(
  baseUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteClassixmail {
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
    listarCaixas: () => chamar(`${base}/mailboxes`),
    criarCaixa: (dados) => chamar(`${base}/mailboxes`, dados),
    listarDominios: () => chamar(`${base}/domains`),
    criarDominio: (dados) => chamar(`${base}/domains`, dados),
    verificarDominio: (dominioId, dados) =>
      chamar(`${base}/domains/${id(dominioId)}/verify`, dados),
    listarTemplates: () => chamar(`${base}/templates`),
    criarTemplate: (dados) => chamar(`${base}/templates`, dados),
    aprovarTemplate: (templateId, dados) =>
      chamar(`${base}/templates/${id(templateId)}/approve`, dados),
    listarCampanhas: () => chamar(`${base}/campaigns`),
    criarCampanha: (dados) => chamar(`${base}/campaigns`, dados),
    buscarCampanha: (campanhaId) => chamar(`${base}/campaigns/${id(campanhaId)}`),
    listarEnvios: (campanhaId) =>
      chamar(`${base}/campaigns/${id(campanhaId)}/sends`),
    agendarCampanha: (campanhaId) =>
      chamar(`${base}/campaigns/${id(campanhaId)}/schedule`, {}),
    enviarCampanha: (campanhaId) =>
      chamar(`${base}/campaigns/${id(campanhaId)}/send`, {}),
    listarDestinatarios: (campaignId) =>
      chamar(`${base}/recipients?campaignId=${encodeURIComponent(campaignId)}`),
    marcarOptOut: (destinatarioId) =>
      chamar(`${base}/recipients/${id(destinatarioId)}/opt-out`, {}),
    visualPreferences: () => chamar(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) => chamar(
      `${base}/visual-preferences`, dados, 'PUT',
    ),
  };
}
