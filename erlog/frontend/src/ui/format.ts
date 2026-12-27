import type { AgrupamentoEntregas } from '../types.js';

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

/** Inteiro positivo. Zero, negativos e frações são recusados. */
export function inteiroPositivo(valor: string | null | undefined): number {
  const texto = String(valor ?? '').trim();
  if (!/^\d+$/.test(texto)) return Number.NaN;
  const numero = Number(texto);
  return Number.isSafeInteger(numero) && numero > 0 ? numero : Number.NaN;
}

export function textoDe(valor: string | null | undefined): string {
  return String(valor ?? '').trim();
}

const STATUS_ENTREGA: Record<string, string> = {
  pending: 'Aguardando atribuição',
  assigned: 'Atribuída',
  in_transit: 'Em transporte',
  delivered: 'Entregue',
  failed: 'Falha na entrega',
  cancelled: 'Cancelada',
};

const STATUS_ROTA: Record<string, string> = {
  planned: 'Planejada',
  in_progress: 'Em andamento',
  completed: 'Concluída',
  cancelled: 'Cancelada',
};

const AGRUPAMENTOS: Record<AgrupamentoEntregas, string> = {
  status: 'Situação',
  zone: 'Zona',
  day: 'Dia',
};

export function rotuloStatusEntrega(status: string): string {
  return STATUS_ENTREGA[status] ?? status;
}

export function rotuloStatusRota(status: string): string {
  return STATUS_ROTA[status] ?? status;
}

export function rotuloAgrupamento(agrupamento: AgrupamentoEntregas): string {
  return AGRUPAMENTOS[agrupamento] ?? agrupamento;
}
