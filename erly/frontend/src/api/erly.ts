/** Cliente da API do agente ERLy. Somente token da pessoa; nenhum segredo. */
import { BASE_API } from '../config.js';
import { requisitar, type FetchImpl } from './http.js';
import type {
  Avaliacao, Conversa, Documento, Mensagem, MetadadoPlanoCota, ModelosPublicados,
  Notificacao, Preferencia, RespostaErly, ResultadoPrivacidade, Template,
} from '../types.js';

export interface ClienteErly {
  modelos(): Promise<ModelosPublicados>;
  metadadoPlanoCota(): Promise<MetadadoPlanoCota>;
  listarConversas(): Promise<Conversa[]>;
  criarConversa(titulo: string, retentionDays?: number): Promise<Conversa>;
  historico(conversationId: string): Promise<Mensagem[]>;
  encerrarConversa(conversationId: string): Promise<Conversa>;
  listarDocumentos(): Promise<Documento[]>;
  criarDocumento(entrada: { titulo: string; trecho: string; origem: string }): Promise<Documento>;
  listarTemplates(): Promise<Template[]>;
  criarTemplate(entrada: {
    code: string; version: number; body: string; variables: string[];
  }): Promise<Template>;
  aprovarTemplate(templateId: string): Promise<Template>;
  enviarMensagem(conversationId: string, entrada: {
    conteudo: string;
    documentoIds?: string[];
    templateId?: string;
    variaveis?: Record<string, string>;
  }): Promise<RespostaErly>;
  registrarAvaliacao(entrada: {
    messageId: string; nota: number; correcao: string; motivo: string;
  }): Promise<Avaliacao>;
  listarAvaliacoes(conversationId: string): Promise<Avaliacao[]>;
  listarPreferencias(): Promise<Preferencia[]>;
  definirPreferencia(chave: string, valor: string): Promise<Preferencia>;
  privacidade(tipo: 'anonimizar' | 'excluir' | 'exportar'): Promise<ResultadoPrivacidade>;
  relatorio(entrada: {
    conversationId: string; recipient: string; subject: string;
    message: string; idempotencyKey: string;
  }): Promise<Notificacao>;
  tentarCapacidade(codigo: string): Promise<void>;
}

export function criarClienteErly(
  erlyUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteErly {
  const base = erlyUrl.replace(/\/+$/, '');
  const comum = { baseUrl: `${base}${BASE_API}`, token, fetchImpl };
  const id = (valor: string) => encodeURIComponent(valor);

  return {
    modelos: () => requisitar<ModelosPublicados>({ ...comum, path: '/modelos' }),
    metadadoPlanoCota: () =>
      requisitar<MetadadoPlanoCota>({ ...comum, path: '/metadado/plano-cota' }),
    listarConversas: () =>
      requisitar<Conversa[]>({ ...comum, path: '/conversas' }),
    criarConversa: (titulo, retentionDays = 30) =>
      requisitar<Conversa>({
        ...comum, path: '/conversas', method: 'POST',
        body: { titulo, retention_days: retentionDays },
      }),
    historico: (conversationId) =>
      requisitar<Mensagem[]>({ ...comum, path: `/conversas/${id(conversationId)}/historico` }),
    encerrarConversa: (conversationId) =>
      requisitar<Conversa>({
        ...comum, path: `/conversas/${id(conversationId)}/encerrar`,
        method: 'POST', body: {},
      }),
    listarDocumentos: () =>
      requisitar<Documento[]>({ ...comum, path: '/documentos' }),
    criarDocumento: (entrada) =>
      requisitar<Documento>({
        ...comum, path: '/documentos', method: 'POST', body: entrada,
      }),
    listarTemplates: () =>
      requisitar<Template[]>({ ...comum, path: '/templates' }),
    criarTemplate: (entrada) =>
      requisitar<Template>({
        ...comum, path: '/templates', method: 'POST',
        body: {
          code: entrada.code,
          version: entrada.version,
          body: entrada.body,
          variables: entrada.variables,
        },
      }),
    aprovarTemplate: (templateId) =>
      requisitar<Template>({
        ...comum, path: `/templates/${id(templateId)}/aprovar`,
        method: 'POST', body: {},
      }),
    enviarMensagem: (conversationId, entrada) =>
      requisitar<RespostaErly>({
        ...comum,
        path: `/conversas/${id(conversationId)}/mensagens`,
        method: 'POST',
        body: {
          conteudo: entrada.conteudo,
          documento_ids: entrada.documentoIds ?? [],
          ...(entrada.templateId ? { template_id: entrada.templateId } : {}),
          variaveis: entrada.variaveis ?? {},
        },
      }),
    registrarAvaliacao: (entrada) =>
      requisitar<Avaliacao>({
        ...comum, path: '/avaliacoes', method: 'POST',
        body: {
          message_id: entrada.messageId,
          nota: entrada.nota,
          correcao: entrada.correcao,
          motivo: entrada.motivo,
        },
      }),
    listarAvaliacoes: (conversationId) =>
      requisitar<Avaliacao[]>({
        ...comum,
        path: `/avaliacoes?conversation_id=${id(conversationId)}`,
      }),
    listarPreferencias: () =>
      requisitar<Preferencia[]>({ ...comum, path: '/preferencias' }),
    definirPreferencia: (chave, valor) =>
      requisitar<Preferencia>({
        ...comum, path: '/preferencias', method: 'PUT',
        body: { chave, valor },
      }),
    privacidade: (tipo) =>
      requisitar<ResultadoPrivacidade>({
        ...comum, path: '/privacidade', method: 'POST', body: { tipo },
      }),
    relatorio: (entrada) =>
      requisitar<Notificacao>({
        ...comum, path: '/relatorios', method: 'POST',
        body: {
          conversation_id: entrada.conversationId,
          recipient: entrada.recipient,
          subject: entrada.subject,
          message: entrada.message,
          idempotency_key: entrada.idempotencyKey,
        },
      }),
    tentarCapacidade: (codigo) =>
      requisitar<void>({
        ...comum, path: `/capacidades/${id(codigo)}/executar`,
        method: 'POST', body: {},
      }).then(() => undefined),
  };
}
