import type { AgrupamentoVendas } from '../types.js';

const dataHora = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export function formatarData(valor: string | null | undefined): string {
  if (!valor) return '—';
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? '—' : dataHora.format(data);
}

/** Valores monetários chegam em centavos; a apresentação é sempre pt-BR. */
export function formatarMoeda(
  centavos: number | null | undefined,
  moeda = 'BRL',
): string {
  if (typeof centavos !== 'number' || !Number.isFinite(centavos)) return '—';
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: moeda || 'BRL',
    }).format(centavos / 100);
  } catch {
    return '—';
  }
}

/** Converte o valor digitado (com vírgula ou ponto decimal) em centavos. */
export function centavosDe(valor: string | null | undefined): number {
  const texto = String(valor ?? '').trim().replace(/\s/g, '');
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(texto)) return Number.NaN;
  const [inteiros, decimais = ''] = texto.replace(',', '.').split('.');
  return Number(inteiros) * 100 + Number(decimais.padEnd(2, '0'));
}

/** Quantidade inteira positiva. Zero, negativos e frações são recusados. */
export function quantidadeDe(valor: string | null | undefined): number {
  const texto = String(valor ?? '').trim();
  if (!/^\d+$/.test(texto)) return Number.NaN;
  const quantidade = Number(texto);
  return Number.isSafeInteger(quantidade) && quantidade > 0
    ? quantidade
    : Number.NaN;
}

export function textoDe(valor: string | null | undefined): string {
  return String(valor ?? '').trim();
}

/** Máscara apenas para apresentação: o backend continua recalculando o preço. */
export function mascaraCentavos(valor: string | null | undefined): string {
  const centavos = centavosDe(valor);
  return Number.isNaN(centavos) ? '' : formatarMoeda(centavos);
}

const STATUS_PRODUTO: Record<string, string> = {
  draft: 'Rascunho',
  published: 'Publicado',
};

const STATUS_PEDIDO: Record<string, string> = {
  pending_payment: 'Aguardando pagamento',
  cancelled: 'Cancelado',
};

const STATUS_DEVOLUCAO: Record<string, string> = {
  requested: 'Solicitada',
  approved: 'Aprovada',
};

const AGRUPAMENTOS: Record<AgrupamentoVendas, string> = {
  product: 'Produto',
  channel: 'Canal',
  day: 'Dia',
};

export function rotuloStatusProduto(status: string): string {
  return STATUS_PRODUTO[status] ?? status;
}

export function rotuloStatusPedido(status: string): string {
  return STATUS_PEDIDO[status] ?? status;
}

export function rotuloStatusDevolucao(status: string): string {
  return STATUS_DEVOLUCAO[status] ?? status;
}

export function rotuloAgrupamento(agrupamento: AgrupamentoVendas): string {
  return AGRUPAMENTOS[agrupamento] ?? agrupamento;
}
