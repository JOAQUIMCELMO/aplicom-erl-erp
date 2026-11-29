/** Formatos devolvidos pela API do ERLy. Nenhum dado vem de fora do ecossistema. */

export interface Conversa {
  id: string;
  titulo: string;
  status: string;
  retentionDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface Mensagem {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  origem: string;
  templateId: string | null;
  templateVersion: number | null;
  moderation: string;
  executionId: string | null;
  traceId: string | null;
  createdAt: string;
}

export interface Documento {
  id: string;
  titulo: string;
  trecho: string;
  origem: string;
}

export interface Template {
  id: string;
  code: string;
  version: number;
  body: string;
  variables: string[];
  status: string;
}

export interface OrigemSelecionada {
  documentId: string;
  origem: string;
  trecho: string;
}

export interface RespostaErly {
  conversa_id: string;
  mensagem_id: string;
  resposta: {
    mensagem_id: string;
    texto: string;
    fontes: string[];
    modo: 'consulta_oficial';
    situacao: 'fundamentado' | 'sem_fundamento' | 'bloqueado_pela_politica';
    capacidade_ia: 'ai.completion';
    situacao_ia: 'a_homologar';
  };
  contexto: OrigemSelecionada[];
  trace_id: string;
}

export interface Avaliacao {
  id: string;
  messageId: string;
  nota: number;
  correcao: string;
  motivo: string;
  createdAt: string;
}

export interface Preferencia {
  chave: string;
  valor: string;
}

export interface ResultadoPrivacidade {
  tipo: 'anonimizar' | 'excluir' | 'exportar';
  registros: number;
  dados?: {
    conversas: unknown[];
    mensagens: unknown[];
    avaliacoes: unknown[];
  };
}

export interface MetadadoPlanoCota {
  aplicativo: string;
  plano: string | null;
  cota: string | null;
  situacao: string;
  fontes: readonly string[];
  motivo: string;
}

export interface Notificacao {
  id: string;
  conversationId: string;
  recipient: string;
  subject: string;
  executionId: string;
  idempotencyKey: string;
  traceId: string;
  createdAt: string;
  reaproveitado?: boolean;
}

export interface ModelosPublicados {
  modelos: readonly { code: string; status: string }[];
  situacao: string;
  motivo: string;
}
