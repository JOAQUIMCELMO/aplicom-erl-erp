import type { EventoDespesa, StatusDespesa } from '../types.js';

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
  const partes = texto.replace(',', '.').split('.');
  const reais = Number(partes[0]);
  const centavos = partes[1] ? Number(partes[1].padEnd(2, '0')) : 0;
  const total = reais * 100 + centavos;
  return Number.isSafeInteger(total) ? total : Number.NaN;
}

const STATUS_DESPESA: Record<string, string> = {
  draft: 'Rascunho',
  pending: 'Aguardando aprovação',
  pending_approval: 'Aguardando aprovação',
  approved: 'Aprovada (ambiente interno)',
  rejected: 'Rejeitada',
  settled: 'Adiantamento baixado',
};

export function rotuloStatusDespesa(status: StatusDespesa): string {
  return STATUS_DESPESA[status] ?? String(status ?? '—');
}

/** Eventos são devolvidos pela API; o navegador nunca os infere. */
export function eventosDaDespesa(
  eventos: EventoDespesa[] | undefined,
): EventoDespesa[] {
  return Array.isArray(eventos) ? eventos : [];
}

export function rotuloEvento(evento: EventoDespesa): string {
  const tipo = typeof evento.type === 'string' ? evento.type : 'evento';
  const ator = typeof evento.actor === 'string' && evento.actor
    ? evento.actor : '—';
  return `${tipo} · ${ator} · ${formatarData(evento.createdAt)}`;
}

/** Linhas agregadas do lote: apenas contagem, sem dado de outra empresa. */
export function linhasDoLote(linhas: unknown): number {
  return Array.isArray(linhas) ? linhas.length : 0;
}
