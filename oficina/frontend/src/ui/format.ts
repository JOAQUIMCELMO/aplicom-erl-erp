import type { EventoOrdem, StatusOrdem } from '../types.js';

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

const STATUS_ORDEM: Record<string, string> = {
  draft: 'Rascunho — aguardando itens e orçamento',
  in_progress: 'Em execução',
  ready: 'Pronta para retirada — aviso enviado pelo Core',
  closed: 'Fechada',
};

export function rotuloStatusOrdem(status: StatusOrdem): string {
  return STATUS_ORDEM[status] ?? String(status ?? '—');
}

export function ordemEstaAberta(status: StatusOrdem): boolean {
  return status !== 'closed';
}

/** Eventos são devolvidos pela API; o navegador nunca os infere. */
export function eventosDaOrdem(eventos: EventoOrdem[] | undefined): EventoOrdem[] {
  return Array.isArray(eventos) ? eventos : [];
}

export function rotuloEvento(evento: EventoOrdem): string {
  const tipo = typeof evento.type === 'string' ? evento.type : 'evento';
  const ator = typeof evento.actor === 'string' && evento.actor
    ? evento.actor : '—';
  return `${tipo} · ${ator} · ${formatarData(evento.createdAt)}`;
}

/** Referência de foto é texto: nenhum binário, upload ou credencial. */
export function referenciaFoto(valor: string | null | undefined): string {
  return textoDe(valor);
}
