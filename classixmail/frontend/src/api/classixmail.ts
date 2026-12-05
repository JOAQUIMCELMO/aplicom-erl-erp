import {
  requisitar, requisitarBinario, type FetchImpl,
} from './http.js';
import { BASE_API } from '../config.js';
import type {
  AnexoResumo, Classificacao, ContaEmail, FiltrosMensagens, LeitorConta,
  MensagemComAnotacao, PreferenciaVisual, RegrasClassificacao, ResumoSincronizacao,
  Saude, TipoClassificacao,
} from '../types.js';

export interface ContaEmailInput {
  provider?: string;
  providerDisplayName?: string;
  externalAccountRef?: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  imapUsername: string;
  mailbox?: string;
  password: string;
}

export interface ClassificacaoInput {
  tipo: TipoClassificacao;
  nomeCurto: string;
  nomeExibicao?: string;
  regras?: RegrasClassificacao;
  ativo?: boolean;
}

export interface ClassificacaoAtualizacao {
  tipo?: TipoClassificacao;
  nomeCurto?: string;
  nomeExibicao?: string;
  regras?: RegrasClassificacao;
  ativo?: boolean;
}

export interface AnotacaoInput {
  classificationId?: string;
  etiqueta?: string;
}

export interface ClienteClassixmail {
  saude(): Promise<Saude>;
  listarContas(): Promise<ContaEmail[]>;
  criarConta(dados: ContaEmailInput): Promise<ContaEmail>;
  sincronizarConta(contaId: string): Promise<ResumoSincronizacao>;
  listarLeitores(contaId: string): Promise<LeitorConta[]>;
  adicionarLeitor(contaId: string, userId: string): Promise<LeitorConta>;
  removerLeitor(contaId: string, userId: string): Promise<unknown>;
  listarClassificacoes(): Promise<Classificacao[]>;
  criarClassificacao(dados: ClassificacaoInput): Promise<Classificacao>;
  atualizarClassificacao(
    id: string, dados: ClassificacaoAtualizacao,
  ): Promise<Classificacao>;
  listarMensagens(filtros?: FiltrosMensagens): Promise<MensagemComAnotacao[]>;
  buscarMensagem(id: string): Promise<MensagemComAnotacao>;
  obterMensagemCrua(id: string): Promise<Blob>;
  listarAnexos(id: string): Promise<AnexoResumo[]>;
  obterAnexo(id: string, attachmentId: string): Promise<Blob>;
  anotarMensagem(id: string, dados: AnotacaoInput): Promise<unknown>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
}

function consulta(filtros: FiltrosMensagens): string {
  const parametros = new URLSearchParams();
  const adicionar = (chave: string, valor: unknown): void => {
    if (valor === undefined || valor === null) return;
    const texto = String(valor).trim();
    if (texto !== '') parametros.set(chave, texto);
  };
  adicionar('accountId', filtros.accountId);
  adicionar('provider', filtros.provider);
  adicionar('etiqueta', filtros.etiqueta);
  adicionar('de', filtros.de);
  adicionar('ate', filtros.ate);
  adicionar('texto', filtros.texto);
  adicionar('limite', filtros.limite);
  adicionar('deslocamento', filtros.deslocamento);
  const texto = parametros.toString();
  return texto ? `?${texto}` : '';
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
    metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  ): Promise<T> => requisitar<T>({
    baseUrl,
    path,
    method: metodo ?? (body === undefined ? 'GET' : 'POST'),
    body,
    token,
    fetchImpl,
  });

  const binario = (path: string): Promise<Blob> => requisitarBinario({
    baseUrl,
    path,
    token,
    fetchImpl,
  });

  const id = (valor: string): string => encodeURIComponent(valor);
  const base = BASE_API;

  return {
    saude: () => chamar('/health'),
    listarContas: () => chamar(`${base}/email-accounts`),
    criarConta: (dados) => chamar(`${base}/email-accounts`, dados),
    sincronizarConta: (contaId) =>
      chamar(`${base}/email-accounts/${id(contaId)}/sync`, {}),
    listarLeitores: (contaId) =>
      chamar(`${base}/email-accounts/${id(contaId)}/viewers`),
    adicionarLeitor: (contaId, userId) =>
      chamar(`${base}/email-accounts/${id(contaId)}/viewers`, { userId }),
    removerLeitor: (contaId, userId) =>
      chamar(
        `${base}/email-accounts/${id(contaId)}/viewers/${id(userId)}`,
        undefined,
        'DELETE',
      ),
    listarClassificacoes: () => chamar(`${base}/classifications`),
    criarClassificacao: (dados) =>
      chamar(`${base}/classifications`, dados),
    atualizarClassificacao: (classificacaoId, dados) =>
      chamar(`${base}/classifications/${id(classificacaoId)}`, dados, 'PATCH'),
    listarMensagens: (filtros = {}) =>
      chamar(`${base}/messages${consulta(filtros)}`),
    buscarMensagem: (mensagemId) =>
      chamar(`${base}/messages/${id(mensagemId)}`),
    obterMensagemCrua: (mensagemId) =>
      binario(`${base}/messages/${id(mensagemId)}/raw`),
    listarAnexos: (mensagemId) =>
      chamar(`${base}/messages/${id(mensagemId)}/attachments`),
    obterAnexo: (mensagemId, anexoId) =>
      binario(`${base}/messages/${id(mensagemId)}/attachments/${id(anexoId)}`),
    anotarMensagem: (mensagemId, dados) =>
      chamar(`${base}/messages/${id(mensagemId)}/annotation`, dados, 'PATCH'),
    visualPreferences: () => chamar(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) => chamar(
      `${base}/visual-preferences`, dados, 'PUT',
    ),
  };
}
