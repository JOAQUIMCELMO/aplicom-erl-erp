/** Formatos devolvidos pela API do APLICOM OFICINA. Apresentação, sem regra de negócio. */

export type StatusOrdem =
  | 'draft' | 'in_progress' | 'ready' | 'closed' | string;

export interface Saude {
  status: string;
  app: string;
}

export interface Placa {
  id: string;
  plate: string;
  originPlate?: string | null;
  conversionRule?: string | null;
  convertedAt?: string | null;
  actor?: string | null;
  validFrom: string;
  validTo?: string | null;
  createdAt?: string;
  /** Nomes alternativos usados apenas para compatibilidade de leitura. */
  valor?: string;
  origem?: string | null;
  regra?: string | null;
  vigente?: boolean;
  validaAte?: string | null;
  criadaEm?: string;
  [chave: string]: unknown;
}

export interface Veiculo {
  id: string;
  customerName: string;
  customerEmail: string;
  make: string;
  model: string;
  modelYear?: number | null;
  createdAt?: string;
  updatedAt?: string;
  /** Nomes alternativos usados apenas para compatibilidade de leitura. */
  placa?: string;
  marca?: string;
  modelo?: string;
  proprietario?: string;
  placas?: Placa[];
  criadoEm?: string;
  [chave: string]: unknown;
}

export interface Peca {
  id: string;
  sku: string;
  description: string;
  unitCostCents: number;
  quantityOnHand: number;
  minQuantity?: number | null;
  createdAt?: string;
  [chave: string]: unknown;
}

export interface Box {
  id: string;
  code: string;
  createdAt?: string;
  [chave: string]: unknown;
}

export interface ItemOrdem {
  id: string;
  kind: 'part' | 'labor' | string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  partId?: string | null;
  createdAt?: string;
  [chave: string]: unknown;
}

export interface Orcamento {
  id: string;
  serviceOrderId?: string;
  totalCents: number;
  status?: string;
  approvalRecord?: string | null;
  approvedAt?: string | null;
  createdAt?: string;
  [chave: string]: unknown;
}

export interface Agendamento {
  id: string;
  serviceOrderId: string;
  bayId: string;
  team: string;
  startsAt: string;
  endsAt: string;
  status?: string;
  createdAt?: string;
  [chave: string]: unknown;
}

export interface Inspecao {
  id: string;
  phase: 'entry' | 'exit' | string;
  checklist: Array<{ item: string; ok: boolean; observacao?: string }>;
  photoKeys: string[];
  createdAt?: string;
  [chave: string]: unknown;
}

/** Eventos são devolvidos pela API; o navegador nunca os infere. */
export interface EventoOrdem {
  type: string;
  actor?: string | null;
  metadata?: unknown;
  createdAt: string;
  [chave: string]: unknown;
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}

export interface Notificacao {
  id: string;
  serviceOrderId: string;
  email: string;
  executionId: string;
  traceId: string;
  connectorVersion?: string | null;
  createdAt?: string;
  [chave: string]: unknown;
}

/** Capacidade executada de verdade: demo determinística do Core. */
export interface ResultadoAviso {
  id?: string;
  status?: string;
  execution_id?: string;
  trace_id?: string;
  connector_version?: string;
  [chave: string]: unknown;
}

/** Vínculo contábil apenas declarado como metadado; integração fica no Core. */
export interface MetadadoContabil {
  destino: string;
  via: string;
  tipo: string;
  descricao: string;
  totalCents: number;
  plate: string;
  budgetId: string;
  closedAt: string;
  [chave: string]: unknown;
}

/** Leitura composta devolvida por `visualizarOrdem`. */
export interface OrdemServico {
  id: string;
  vehicleId: string;
  plateHistoryId?: string | null;
  plate: string;
  diagnostic: string;
  entryAt: string;
  customerEmail?: string | null;
  status: StatusOrdem;
  accountingMetadata?: MetadadoContabil | null;
  createdAt?: string;
  updatedAt?: string;
  closedAt?: string | null;
  items?: ItemOrdem[];
  events?: EventoOrdem[];
  budget?: Orcamento | null;
  notifications?: Notificacao[];
  inspections?: Inspecao[];
  appointments?: Agendamento[];
  integracoes?: Array<{
    destino: string;
    tipo: string;
    via: string;
    descricao: string;
  }>;
  [chave: string]: unknown;
}

export interface Contadores {
  veiculos: number;
  ordensAbertas: number;
  agendamentos: number;
  pecasSaldoBaixo: number;
}
