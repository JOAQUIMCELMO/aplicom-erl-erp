/** Tipos públicos devolvidos pela API da APLICOM ENTREGAS. Nenhum segredo aqui. */

export interface Saude {
  status: string;
  app: string;
}

export interface Zona {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  cepPrefix: string;
  active: boolean;
  createdAt: string;
}

export interface OpcaoEntrega {
  id: string;
  tenantId: string;
  code: string;
  description: string;
  amountCents: number;
  active: boolean;
  createdAt: string;
}

export interface Veiculo {
  id: string;
  tenantId: string;
  code: string;
  plate: string;
  originalPlate: string;
  plateRule: string | null;
  model: string | null;
  capacityKg: number;
  active: boolean;
  createdAt: string;
}

export interface Entregador {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
}

export interface Parada {
  id: string;
  deliveryNumber: string;
  status: string;
  position: number | null;
}

export interface Rota {
  id: string;
  code: string;
  vehicleId: string;
  driverId: string;
  startsAt: string;
  endsAt: string;
  status: string;
  createdAt: string;
  deliveries: Parada[];
}

export interface NotificacaoEntrega {
  executionId: string;
  traceId: string;
  connectorVersion: string | null;
  idempotencyKey: string;
}

export interface Checkpoint {
  status: string;
  note: string | null;
  actor: string | null;
  createdAt: string;
}

export interface Comprovante {
  recipientName: string;
  note: string | null;
  reference: string;
  createdAt: string;
}

export interface Entrega {
  id: string;
  deliveryNumber: string;
  idempotencyKey: string;
  reference: string | null;
  zoneId: string;
  deliveryOptionId: string;
  recipientName: string;
  address: string;
  cep: string;
  scheduledFrom: string;
  scheduledTo: string;
  status: string;
  routeId: string | null;
  position: number | null;
  createdAt: string;
  checkpoints: Checkpoint[];
  proof: Comprovante | null;
  notifications: NotificacaoEntrega[];
}

export interface GrupoEntrega {
  key: string;
  count: number;
}

export type AgrupamentoEntregas = 'status' | 'zone' | 'day';

export interface RelatorioEntregas {
  groupBy: AgrupamentoEntregas;
  deliveryCount: number;
  groups: GrupoEntrega[];
}

export interface Contadores {
  zonas: number;
  opcoes: number;
  veiculos: number;
  entregadores: number;
  rotas: number;
  entregas: number;
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
