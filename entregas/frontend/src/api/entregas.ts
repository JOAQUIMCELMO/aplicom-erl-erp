import { requisitar, type FetchImpl } from './http.js';
import { BASE_API } from '../config.js';
import type {
  AgrupamentoEntregas, Entrega, Entregador, OpcaoEntrega, PreferenciaVisual,
  RelatorioEntregas, Rota, Saude, Veiculo, Zona,
} from '../types.js';

export interface DadosZona {
  code: string;
  name: string;
  cepPrefix: string;
  active?: boolean;
}

export interface DadosOpcao {
  code: string;
  description: string;
  amountCents: number;
  active?: boolean;
}

export interface DadosVeiculo {
  code: string;
  plate: string;
  model?: string;
  capacityKg: number;
  active?: boolean;
}

export interface DadosEntregador {
  code: string;
  name: string;
  active?: boolean;
}

export interface DadosRota {
  code: string;
  vehicleId: string;
  driverId: string;
  startsAt: string;
  endsAt: string;
}

export interface DadosEntrega {
  idempotencyKey: string;
  reference?: string;
  zoneId: string;
  deliveryOptionId: string;
  recipientName: string;
  address: string;
  cep: string;
  scheduledFrom: string;
  scheduledTo: string;
}

export interface DadosAtribuicao {
  routeId: string;
  position: number;
}

export interface DadosConclusao {
  recipientName: string;
  note?: string;
  reference: string;
  actor: string;
}

/** Todas as chamadas usam o token da pessoa; o tenant vem do token no Core. */
export interface ClienteEntregas {
  saude(): Promise<Saude>;
  listarZonas(): Promise<Zona[]>;
  criarZona(dados: DadosZona): Promise<Zona>;
  listarOpcoes(): Promise<OpcaoEntrega[]>;
  criarOpcao(dados: DadosOpcao): Promise<OpcaoEntrega>;
  listarVeiculos(): Promise<Veiculo[]>;
  criarVeiculo(dados: DadosVeiculo): Promise<Veiculo>;
  listarEntregadores(): Promise<Entregador[]>;
  criarEntregador(dados: DadosEntregador): Promise<Entregador>;
  listarRotas(): Promise<Rota[]>;
  criarRota(dados: DadosRota): Promise<Rota>;
  buscarRota(id: string): Promise<Rota>;
  iniciarRota(id: string): Promise<Rota & { replay: boolean }>;
  cancelarRota(id: string, actor: string): Promise<Rota>;
  listarEntregas(): Promise<Entrega[]>;
  criarEntrega(dados: DadosEntrega): Promise<Entrega>;
  buscarEntrega(id: string): Promise<Entrega>;
  atribuirEntrega(id: string, dados: DadosAtribuicao): Promise<Entrega>;
  cancelarEntrega(id: string, actor: string): Promise<Entrega>;
  concluirEntrega(
    id: string, dados: DadosConclusao,
  ): Promise<Entrega & { replay: boolean }>;
  falharEntrega(id: string, actor: string, reason: string): Promise<Entrega>;
  relatorioEntregas(
    from: string, to: string, groupBy: AgrupamentoEntregas,
  ): Promise<RelatorioEntregas>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
  /** shipping.quote está A HOMOLOGAR: o backend nega com 403. */
  cotarFrete(dados: Record<string, unknown>): Promise<unknown>;
  /** tracking.query está A HOMOLOGAR: o backend nega com 403. */
  consultarRastreio(dados: Record<string, unknown>): Promise<unknown>;
}

export function criarClienteEntregas(
  baseUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteEntregas {
  const obter = <T>(path: string): Promise<T> =>
    requisitar<T>({ baseUrl, path, token, fetchImpl });
  const enviar = <T>(path: string, body: unknown = {}): Promise<T> =>
    requisitar<T>({ baseUrl, path, method: 'POST', body, token, fetchImpl });

  const id = (valor: string): string => encodeURIComponent(valor);
  const base = BASE_API;
  const zonas = `${base}/zones`;
  const opcoes = `${base}/delivery-options`;
  const veiculos = `${base}/vehicles`;
  const entregadores = `${base}/drivers`;
  const rotas = `${base}/routes`;
  const entregas = `${base}/deliveries`;

  return {
    saude: () => obter('/health'),
    listarZonas: () => obter(zonas),
    criarZona: (dados) => enviar(zonas, dados),
    listarOpcoes: () => obter(opcoes),
    criarOpcao: (dados) => enviar(opcoes, dados),
    listarVeiculos: () => obter(veiculos),
    criarVeiculo: (dados) => enviar(veiculos, dados),
    listarEntregadores: () => obter(entregadores),
    criarEntregador: (dados) => enviar(entregadores, dados),
    listarRotas: () => obter(rotas),
    criarRota: (dados) => enviar(rotas, dados),
    buscarRota: (rotaId) => obter(`${rotas}/${id(rotaId)}`),
    iniciarRota: (rotaId) => enviar(`${rotas}/${id(rotaId)}/start`),
    cancelarRota: (rotaId, actor) =>
      enviar(`${rotas}/${id(rotaId)}/cancel`, { actor }),
    listarEntregas: () => obter(entregas),
    criarEntrega: (dados) => enviar(entregas, dados),
    buscarEntrega: (entregaId) => obter(`${entregas}/${id(entregaId)}`),
    atribuirEntrega: (entregaId, dados) =>
      enviar(`${entregas}/${id(entregaId)}/assign`, dados),
    cancelarEntrega: (entregaId, actor) =>
      enviar(`${entregas}/${id(entregaId)}/cancel`, { actor }),
    concluirEntrega: (entregaId, dados) =>
      enviar(`${entregas}/${id(entregaId)}/complete`, dados),
    falharEntrega: (entregaId, actor, reason) =>
      enviar(`${entregas}/${id(entregaId)}/fail`, { actor, reason }),
    relatorioEntregas: (from, to, groupBy) => obter(
      `${base}/reports/deliveries?from=${encodeURIComponent(from)}`
      + `&to=${encodeURIComponent(to)}&groupBy=${id(groupBy)}`,
    ),
    visualPreferences: () => obter(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) => requisitar<PreferenciaVisual>({
      baseUrl,
      path: `${base}/visual-preferences`,
      method: 'PUT',
      body: dados,
      token,
      fetchImpl,
    }),
    cotarFrete: (dados) => enviar(`${base}/shipping/quotes`, dados),
    consultarRastreio: (dados) => enviar(`${base}/tracking/queries`, dados),
  };
}
