import type { Assinatura, EventoAssinatura } from '../types.js';

const dataHora = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export function formatarData(valor: string | null | undefined): string {
  if (!valor) return '—';
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? '—' : dataHora.format(data);
}

/** Valores monetários são centavos inteiros; a conversão é só apresentação. */
export function formatarMoeda(
  centavos: number | null | undefined,
  moeda = 'BRL',
): string {
  if (typeof centavos !== 'number' || !Number.isFinite(centavos)) return '—';
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: moeda,
    }).format(centavos / 100);
  } catch {
    return `${(centavos / 100).toFixed(2)} ${moeda}`;
  }
}

export function centavosDe(valor: string | number | null | undefined): number {
  if (typeof valor === 'number') return valor;
  const texto = String(valor ?? '').trim();
  if (!/^\d+$/.test(texto)) return Number.NaN;
  const numero = Number(texto);
  return Number.isSafeInteger(numero) ? numero : Number.NaN;
}

/** CA-PAY-004: validação local, antes de qualquer chamada à API. */
export function valorReembolsoValido(
  valorCents: number,
  valorCobrancaCents: number,
): boolean {
  return Number.isSafeInteger(valorCents)
    && Number.isSafeInteger(valorCobrancaCents)
    && valorCents > 0
    && valorCents <= valorCobrancaCents;
}

const STATUS_COBRANCA: Record<string, string> = {
  pending_homologacao: 'Aguardando homologação (sem confirmação de pagamento)',
  pending: 'Aguardando homologação (sem confirmação de pagamento)',
  failed: 'Falha registrada (sem confirmação de pagamento)',
  cancelled: 'Cancelada',
  canceled: 'Cancelada',
};

const STATUS_ASSINATURA: Record<string, string> = {
  active: 'Ativa',
  paused: 'Pausada',
  cancelled: 'Cancelada',
  canceled: 'Cancelada',
  expired: 'Encerrada',
};

const STATUS_REEMBOLSO: Record<string, string> = {
  pending_homologacao: 'Aguardando homologação (nenhum estorno executado)',
  pending: 'Aguardando homologação (nenhum estorno executado)',
  failed: 'Falha registrada (nenhum estorno executado)',
};

const CICLO: Record<string, string> = {
  weekly: 'Semanal',
  monthly: 'Mensal',
  yearly: 'Anual',
};

function rotulo(tabela: Record<string, string>, valor: string): string {
  return tabela[valor] ?? valor;
}

export function rotuloStatusCobranca(status: string): string {
  return rotulo(STATUS_COBRANCA, status);
}

export function rotuloStatusAssinatura(status: string): string {
  return rotulo(STATUS_ASSINATURA, status);
}

export function rotuloStatusReembolso(status: string): string {
  return rotulo(STATUS_REEMBOLSO, status);
}

export function rotuloCiclo(ciclo: string): string {
  return rotulo(CICLO, ciclo);
}

/**
 * Eventos de assinatura são devolvidos pela API junto da assinatura. Nenhum
 * evento é inferido pelo navegador: ausência é apresentada como ausência.
 */
export function eventosDaAssinatura(assinatura: Assinatura): EventoAssinatura[] {
  return Array.isArray(assinatura.events) ? assinatura.events : [];
}

export function rotuloEvento(evento: EventoAssinatura): string {
  const tipo = typeof evento.type === 'string' ? evento.type : 'evento';
  const ator = typeof evento.actor === 'string' ? evento.actor : '—';
  const quando = formatarData(
    typeof evento.at === 'string'
      ? evento.at
      : typeof evento.createdAt === 'string' ? evento.createdAt : null,
  );
  return `${tipo} · ${ator} · ${quando}`;
}
