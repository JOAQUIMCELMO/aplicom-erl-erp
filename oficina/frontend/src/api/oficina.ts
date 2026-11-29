import { requisitar, type FetchImpl } from './http.js';
import { BASE_API } from '../config.js';
import type {
  Agendamento, Box, EventoOrdem, Inspecao, ItemOrdem, Orcamento,
  OrdemServico, Peca, Placa, PreferenciaVisual, ResultadoAviso, Saude, Veiculo,
} from '../types.js';

export interface DadosVeiculo {
  plate: string;
  customerName: string;
  customerEmail: string;
  make: string;
  model: string;
  modelYear?: number;
}

export interface DadosTrocaPlaca {
  plate: string;
  validFrom?: string;
}

export interface DadosPeca {
  sku: string;
  description: string;
  unitCostCents: number;
  quantityOnHand: number;
  minQuantity?: number;
}

/** União discriminada exatamente como no contrato do backend. */
export type DadosItem =
  | { kind: 'part'; partId: string; quantity: number }
  | {
    kind: 'labor';
    description: string;
    quantity: number;
    unitPriceCents: number;
  };

export interface DadosAgendamento {
  bayId: string;
  team: string;
  startsAt: string;
  endsAt: string;
}

export interface DadosInspecao {
  phase: 'entry' | 'exit';
  checklist: Array<{ item: string; ok: boolean; observacao?: string }>;
  /** Chaves externas opacas: nunca URL, upload ou credencial no navegador. */
  photoKeys: string[];
}

export interface DadosAprovacao {
  actor: string;
  approvalRecord: string;
}

/** Todas as chamadas usam o token da pessoa; o tenant vem do token no Core. */
export interface ClienteOficina {
  saude(): Promise<Saude>;
  listarVeiculos(placa?: string): Promise<Veiculo[]>;
  criarVeiculo(dados: DadosVeiculo): Promise<Veiculo>;
  buscarVeiculo(id: string): Promise<Veiculo>;
  listarPlacas(id: string): Promise<Placa[]>;
  trocarPlaca(id: string, dados: DadosTrocaPlaca): Promise<Placa>;
  converterPlaca(id: string, dados: DadosAprovacaoActor): Promise<Placa>;
  /** vehicle.data_query está A HOMOLOGAR: o backend bloqueia com 403. */
  consultarDadosPlaca(id: string): Promise<unknown>;
  listarPecas(): Promise<Peca[]>;
  criarPeca(dados: DadosPeca): Promise<Peca>;
  listarBoxes(): Promise<Box[]>;
  criarBox(dados: { code: string }): Promise<Box>;
  criarOrdem(dados: {
    vehicleId: string;
    diagnostic: string;
    entryAt?: string;
    customerEmail?: string;
  }): Promise<OrdemServico>;
  listarOrdens(): Promise<OrdemServico[]>;
  buscarOrdem(id: string): Promise<OrdemServico>;
  /** Itens, inspeções e agendamentos vêm da leitura composta da ordem. */
  listarItens(id: string): Promise<ItemOrdem[]>;
  adicionarItem(id: string, dados: DadosItem): Promise<ItemOrdem>;
  gerarOrcamento(id: string): Promise<Orcamento>;
  aprovarOrcamento(budgetId: string, dados: DadosAprovacao): Promise<Orcamento>;
  listarAgendamentos(ordemId?: string): Promise<Agendamento[]>;
  criarAgendamento(
    ordemId: string, dados: DadosAgendamento,
  ): Promise<Agendamento>;
  iniciarOrdem(id: string): Promise<OrdemServico>;
  listarInspecoes(id: string): Promise<Inspecao[]>;
  adicionarInspecao(id: string, dados: DadosInspecao): Promise<Inspecao>;
  concluirOrdem(id: string): Promise<ResultadoAviso | OrdemServico>;
  fecharOrdem(id: string): Promise<OrdemServico>;
  listarEventos(id: string): Promise<EventoOrdem[]>;
  /** fiscal.document_process está A HOMOLOGAR: o backend bloqueia com 403. */
  emitirDocumentoFiscal(id: string): Promise<unknown>;
  visualPreferences(): Promise<PreferenciaVisual>;
  salvarVisualPreferences(dados: {
    ambiente: string | null; modo: 'claro' | 'escuro';
  }): Promise<PreferenciaVisual>;
}

export interface DadosAprovacaoActor {
  actor: string;
}

function itensDaOrdem(ordem: OrdemServico): ItemOrdem[] {
  return Array.isArray(ordem.items) ? ordem.items : [];
}

function inspecoesDaOrdem(ordem: OrdemServico): Inspecao[] {
  return Array.isArray(ordem.inspections) ? ordem.inspections : [];
}

function agendamentosDaOrdem(ordem: OrdemServico): Agendamento[] {
  return Array.isArray(ordem.appointments) ? ordem.appointments : [];
}

export function criarClienteOficina(
  baseUrl: string,
  token: string,
  fetchImpl?: FetchImpl,
): ClienteOficina {
  const obter = <T>(path: string): Promise<T> =>
    requisitar<T>({ baseUrl, path, token, fetchImpl });
  const enviar = <T>(path: string, body: unknown = {}): Promise<T> =>
    requisitar<T>({ baseUrl, path, method: 'POST', body, token, fetchImpl });
  const salvar = <T>(path: string, body: unknown): Promise<T> =>
    requisitar<T>({ baseUrl, path, method: 'PUT', body, token, fetchImpl });

  const id = (valor: string): string => encodeURIComponent(valor);
  const base = BASE_API;
  const vehicles = `${base}/vehicles`;
  const orders = `${base}/service-orders`;

  return {
    saude: () => obter('/health'),
    listarVeiculos: (placa) => obter(
      placa ? `${vehicles}?plate=${encodeURIComponent(placa)}` : vehicles,
    ),
    criarVeiculo: (dados) => enviar(vehicles, dados),
    buscarVeiculo: (veiculoId) => obter(`${vehicles}/${id(veiculoId)}`),
    listarPlacas: (veiculoId) => obter(`${vehicles}/${id(veiculoId)}/plates`),
    trocarPlaca: (veiculoId, dados) =>
      enviar(`${vehicles}/${id(veiculoId)}/plates`, dados),
    converterPlaca: (veiculoId, dados) =>
      enviar(`${vehicles}/${id(veiculoId)}/convert-plate`, dados),
    consultarDadosPlaca: (veiculoId) =>
      enviar(`${vehicles}/${id(veiculoId)}/data-query`),
    listarPecas: () => obter(`${base}/parts`),
    criarPeca: (dados) => enviar(`${base}/parts`, dados),
    listarBoxes: () => obter(`${base}/bays`),
    criarBox: (dados) => enviar(`${base}/bays`, dados),
    criarOrdem: (dados) => enviar(orders, dados),
    listarOrdens: () => obter(orders),
    buscarOrdem: (ordemId) => obter(`${orders}/${id(ordemId)}`),
    listarItens: async (ordemId) =>
      itensDaOrdem(await obter<OrdemServico>(`${orders}/${id(ordemId)}`)),
    adicionarItem: (ordemId, dados) =>
      enviar(`${orders}/${id(ordemId)}/items`, dados),
    gerarOrcamento: (ordemId) => enviar(`${orders}/${id(ordemId)}/budget`),
    aprovarOrcamento: (budgetId, dados) =>
      enviar(`${base}/budgets/${id(budgetId)}/approve`, dados),
    listarAgendamentos: async (ordemId) => {
      if (ordemId) {
        return agendamentosDaOrdem(
          await obter<OrdemServico>(`${orders}/${id(ordemId)}`),
        );
      }
      const ordens = await obter<OrdemServico[]>(orders);
      const listas = await Promise.all(
        ordens.map(async (ordem) => agendamentosDaOrdem(
          await obter<OrdemServico>(`${orders}/${id(ordem.id)}`),
        )),
      );
      return listas.flat();
    },
    criarAgendamento: (ordemId, dados) =>
      enviar(`${orders}/${id(ordemId)}/appointments`, dados),
    iniciarOrdem: (ordemId) => enviar(`${orders}/${id(ordemId)}/start`),
    listarInspecoes: async (ordemId) =>
      inspecoesDaOrdem(await obter<OrdemServico>(`${orders}/${id(ordemId)}`)),
    adicionarInspecao: (ordemId, dados) =>
      enviar(`${orders}/${id(ordemId)}/inspections`, dados),
    concluirOrdem: (ordemId) => enviar(`${orders}/${id(ordemId)}/complete`),
    fecharOrdem: (ordemId) => enviar(`${orders}/${id(ordemId)}/close`),
    listarEventos: (ordemId) => obter(`${orders}/${id(ordemId)}/events`),
    emitirDocumentoFiscal: (ordemId) =>
      enviar(`${orders}/${id(ordemId)}/invoice`),
    visualPreferences: () => obter(`${base}/visual-preferences`),
    salvarVisualPreferences: (dados) =>
      salvar(`${base}/visual-preferences`, dados),
  };
}
