/** Formatos devolvidos pela API do CLASSIXQUESTY. Apresentação, sem regra de negócio. */

export type TipoPergunta = 'text' | 'single_choice' | 'multiple_choice' | 'scale';
export type StatusFormulario = 'draft' | 'published' | 'closed' | string;
export type PoliticaExclusao = 'delete' | 'anonymize';

export interface Formulario {
  id: string;
  title: string;
  description?: string | null;
  status: StatusFormulario;
  anonymous: boolean;
  consentRequired: boolean;
  closesAt: string;
  version: number;
  publishedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Pergunta {
  id: string;
  formId: string;
  key: string;
  label: string;
  type: TipoPergunta;
  required: boolean;
  options?: string[] | null;
  position?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Resposta {
  id: string;
  formId: string;
  anonymous: boolean;
  consent: boolean;
  answers: Array<{ key: string; value: unknown }>;
  createdAt: string;
  anonimizada?: boolean;
  excluida?: boolean;
  [chave: string]: unknown;
}

export interface RelatorioPergunta {
  key: string;
  label: string;
  type: TipoPergunta | string;
  contagem: number;
  distribuicao: unknown;
  motivo?: string | null;
}

export interface Relatorio {
  total: number;
  porPergunta: RelatorioPergunta[];
  minimoAmostral: number;
}

export interface EventoFormulario {
  type: string;
  actor?: string | null;
  createdAt: string;
  [chave: string]: unknown;
}

/** Única capacidade executada de verdade: demo determinística do Core. */
export interface Convite {
  execution_id: string;
  trace_id: string;
  enviado: boolean;
  participantKey: string;
}

export interface ResultadoPublicacao {
  id: string;
  status: string;
  version: number;
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Saude {
  status: string;
  app: string;
}

export interface Contadores {
  formularios: number;
  respostas: number;
  convites: number;
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
