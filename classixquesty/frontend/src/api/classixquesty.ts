import { requisitar, type FetchImpl } from './http.js';
import { BASE_API } from '../config.js';
import type {
  Convite, EventoFormulario, Formulario, Pergunta, PoliticaExclusao,
  PreferenciaVisual, Relatorio, Resposta, ResultadoPublicacao, Saude, TipoPergunta,
} from '../types.js';

export interface ClienteClassixquesty {
  saude(): Promise<Saude>;
  listarFormularios(): Promise<Formulario[]>;
  criarFormulario(dados: {
    title: string;
    description?: string;
    anonymous: boolean;
    consentRequired: boolean;
    closesAt: string;
  }): Promise<Formulario>;
  buscarFormulario(id: string): Promise<Formulario>;
  listarPerguntas(id: string): Promise<Pergunta[]>;
  criarPergunta(id: string, dados: {
    key: string;
    label: string;
    type: TipoPergunta;
    required: boolean;
    options?: string[];
    position?: number;
  }): Promise<Pergunta>;
  publicarFormulario(id: string, dados: { actor: string }): Promise<ResultadoPublicacao>;
  encerrarFormulario(id: string, dados: { actor: string }): Promise<Formulario>;
  /** Única capacidade executada de verdade: email.send, demo determinística do Core. */
  convidarEmail(id: string, dados: { email: string; message?: string }): Promise<Convite>;
  /** survey.create está a homologar: o backend bloqueia com CAPABILITY_NOT_PUBLISHED. */
  publicarExterno(id: string): Promise<unknown>;
  /** notification.push está a homologar: bloqueio seguro esperado. */
  lembrar(id: string, dados: { email?: string }): Promise<unknown>;
  listarRespostas(id: string): Promise<Resposta[]>;
  registrarResposta(id: string, dados: {
    participantKey: string;
    consent: boolean;
    answers: Array<{ key: string; value: unknown }>;
    origin?: string;
  }): Promise<Resposta>;
  anonimizarResposta(id: string, dados: { actor: string }): Promise<Resposta>;
  excluirResposta(id: string, dados: {
    actor: string;
    policy: PoliticaExclusao;
  }): Promise<Resposta>;
  relatorio(id: string): Promise<Relatorio>;
  listarEventos(id: string): Promise<EventoFormulario[]>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
}

/** Todas as chamadas usam o token da pessoa; o tenant vem do token no Core. */
export function criarClienteClassixquesty(
  baseUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteClassixquesty {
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
  const forms = `${base}/forms`;

  return {
    saude: () => chamar('/health'),
    listarFormularios: () => chamar(forms),
    criarFormulario: (dados) => chamar(forms, dados),
    buscarFormulario: (formularioId) => chamar(`${forms}/${id(formularioId)}`),
    listarPerguntas: (formularioId) =>
      chamar(`${forms}/${id(formularioId)}/questions`),
    criarPergunta: (formularioId, dados) =>
      chamar(`${forms}/${id(formularioId)}/questions`, dados),
    publicarFormulario: (formularioId, dados) =>
      chamar(`${forms}/${id(formularioId)}/publish`, dados),
    encerrarFormulario: (formularioId, dados) =>
      chamar(`${forms}/${id(formularioId)}/close`, dados),
    convidarEmail: (formularioId, dados) =>
      chamar(`${forms}/${id(formularioId)}/invite`, dados),
    publicarExterno: (formularioId) =>
      chamar(`${forms}/${id(formularioId)}/publish-external`, {}),
    lembrar: (formularioId, dados) =>
      chamar(`${forms}/${id(formularioId)}/remind`, dados),
    listarRespostas: (formularioId) =>
      chamar(`${forms}/${id(formularioId)}/responses`),
    registrarResposta: (formularioId, dados) =>
      chamar(`${forms}/${id(formularioId)}/responses`, dados),
    anonimizarResposta: (respostaId, dados) =>
      chamar(`${base}/responses/${id(respostaId)}/anonymize`, dados),
    excluirResposta: (respostaId, dados) =>
      chamar(`${base}/responses/${id(respostaId)}/exclude`, dados),
    relatorio: (formularioId) =>
      chamar(`${forms}/${id(formularioId)}/report`),
    listarEventos: (formularioId) =>
      chamar(`${forms}/${id(formularioId)}/events`),
    visualPreferences: () => chamar(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) => chamar(
      `${base}/visual-preferences`, dados, 'PUT',
    ),
  };
}
