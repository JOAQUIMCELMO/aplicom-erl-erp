import type { Conciliacao, Lancamento, TipoMovimento } from '../types.js';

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

/**
 * Máscara local de apresentação: `1234,5` → `1.234,50`. Não substitui a
 * validação do backend e nunca altera o valor que será enviado.
 */
export function mascaraCentavos(valor: string | null | undefined): string {
  const centavos = centavosDe(valor);
  return Number.isNaN(centavos) ? '' : formatarMoeda(centavos).replace('R$', '').trim();
}

/** Quantidades são inteiras e positivas; valores inválidos viram NaN. */
export function quantidadeDe(valor: string | null | undefined): number {
  const texto = String(valor ?? '').trim();
  if (!/^\d+$/.test(texto)) return Number.NaN;
  const numero = Number(texto);
  return Number.isSafeInteger(numero) && numero > 0 ? numero : Number.NaN;
}

export function textoDe(valor: string | null | undefined): string {
  return String(valor ?? '').trim();
}

const STATUS_LANCAMENTO: Record<string, string> = {
  draft: 'Rascunho',
  posted: 'Lançado',
  reversed: 'Estornado',
  cancelled: 'Cancelado',
};

export function rotuloStatusLancamento(status: string | null | undefined): string {
  return STATUS_LANCAMENTO[status ?? ''] ?? String(status ?? '—');
}

const STATUS_CONCILIACAO: Record<string, string> = {
  pending: 'Pendente',
  matched: 'Conciliado',
  divergent: 'Divergente',
  reviewed: 'Revisado',
};

export function rotuloStatusConciliacao(status: string | null | undefined): string {
  return STATUS_CONCILIACAO[status ?? ''] ?? String(status ?? '—');
}

const TIPOS_MOVIMENTO: Record<TipoMovimento, string> = {
  entry: 'Entrada',
  exit: 'Saída',
  transfer: 'Transferência',
};

export function rotuloMovimento(tipo: TipoMovimento | string): string {
  return TIPOS_MOVIMENTO[tipo as TipoMovimento] ?? String(tipo ?? '—');
}

/** Apenas apresentação do que a API devolveu, sem inferir regra contábil. */
export function rotuloConciliacao(conciliacao: Conciliacao): string {
  const revisado = conciliacao.reviewedBy
    ? ` · revisado por ${conciliacao.reviewedBy}` : '';
  return `${conciliacao.statementLineId} ↔ ${conciliacao.journalLineId} · ${
    rotuloStatusConciliacao(conciliacao.status)
  } · diferença ${formatarMoeda(conciliacao.differenceCents)}${revisado}`;
}

export function rotuloLancamento(lancamento: Lancamento): string {
  return `${lancamento.description} · ${formatarData(lancamento.entryDate)} · ${
    formatarMoeda(lancamento.totalDebitCents)
  } · ${rotuloStatusLancamento(lancamento.status)}`;
}

/** Hierarquia é só indentação visual do código devolvido pelo backend. */
export function indentacaoCodigo(code: string): string {
  const nivel = (code.match(/\./g) ?? []).length;
  return `${'— '.repeat(Math.min(nivel, 6))}${code}`;
}
