/** Formatos devolvidos pela API do CLASSIXMAIL. Apresentação, sem regra de negócio. */

export type TipoClassificacao = 'fabrica' | 'pessoa' | 'diversos';

export interface RegrasClassificacao {
  remetentes?: string[];
  dominios?: string[];
  assuntos?: string[];
  palavras?: string[];
}

export interface ContaEmail {
  id: string;
  ownerUserId: string | null;
  provider: string;
  providerDisplayName: string;
  externalAccountRef: string;
  imapHost?: string | null;
  imapPort?: number | null;
  imapSecure: boolean;
  imapUsername?: string | null;
  mailbox: string;
  status: string;
  lastSyncCursor?: string | null;
  lastSyncedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Usuário de confiança autorizado pelo dono a ler e classificar o acervo. */
export interface LeitorConta {
  userId: string;
  grantedBy: string;
  createdAt?: string;
}

/** Resumo de um lote de sincronização IMAP devolvido pelo backend. */
export interface ResumoSincronizacao {
  fetched: number;
  created: number;
  hasMore: boolean;
  lastUid: number;
}

export interface Classificacao {
  id: string;
  tipo: TipoClassificacao | string;
  nomeCurto: string;
  nomeExibicao: string;
  regras: RegrasClassificacao;
  ativo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AnexoResumo {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  createdAt?: string;
}

export interface MensagemArquivada {
  id: string;
  tenantId?: string;
  accountId: string;
  provider: string;
  providerDisplayName: string;
  externalMessageId: string;
  rawSha256: string;
  subject: string;
  fromAddress: string;
  fromName?: string | null;
  toAddresses: string[];
  ccAddresses: string[];
  sentAt?: string | null;
  receivedAt?: string | null;
  bodyText?: string | null;
  bodyHtml?: string | null;
  headers?: Record<string, string>;
  hasAttachments: boolean;
  attachmentCount: number;
  createdAt?: string;
}

export interface AnotacaoMensagem {
  id: string;
  messageId: string;
  classificationId?: string | null;
  etiqueta: string;
  etiquetaManual: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MensagemComAnotacao {
  mensagem: MensagemArquivada;
  anotacao: AnotacaoMensagem | null;
  classificacao: Classificacao | null;
}

export interface FiltrosMensagens {
  accountId?: string;
  provider?: string;
  etiqueta?: string;
  de?: string;
  ate?: string;
  texto?: string;
  limite?: number;
  deslocamento?: number;
}

export interface Saude {
  status: string;
  app: string;
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
