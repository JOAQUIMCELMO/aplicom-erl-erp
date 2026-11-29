import type { EventoConversa } from '../types.js';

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

export function quantidadeDe(valor: string | number | null | undefined): number {
  if (typeof valor === 'number') return valor;
  const texto = String(valor ?? '').trim();
  if (!/^\d+$/.test(texto)) return Number.NaN;
  const numero = Number(texto);
  return Number.isSafeInteger(numero) ? numero : Number.NaN;
}

/** Validação local antes de registrar o pedido; nenhuma cobrança é executada. */
export function itensPedidoValidos(
  itens: Array<{ sku: string; quantity: number }>,
): boolean {
  return Array.isArray(itens)
    && itens.length > 0
    && itens.every((item) =>
      typeof item.sku === 'string'
      && item.sku.trim().length > 0
      && Number.isSafeInteger(item.quantity)
      && item.quantity > 0);
}

const TIPO_CONTATO: Record<string, string> = {
  cliente: 'Cliente',
  empresa_compradora: 'Empresa compradora',
};

const CANAL: Record<string, string> = {
  whatsapp: 'WhatsApp (registro local)',
  email: 'E-mail',
};

const STATUS_CONVERSA: Record<string, string> = {
  aberta: 'Aberta',
  encerrada: 'Encerrada',
  closed: 'Encerrada',
};

const STATUS_PEDIDO: Record<string, string> = {
  pending_homologacao: 'Aguardando homologação (sem confirmação de pagamento)',
  pending: 'Aguardando homologação (sem confirmação de pagamento)',
  failed: 'Falha registrada (sem confirmação de pagamento)',
};

function rotulo(tabela: Record<string, string>, valor: string): string {
  return tabela[valor] ?? valor;
}

export function rotuloTipoContato(tipo: string): string {
  return rotulo(TIPO_CONTATO, tipo);
}

export function rotuloCanal(canal: string): string {
  return rotulo(CANAL, canal);
}

export function rotuloStatusConversa(status: string): string {
  return rotulo(STATUS_CONVERSA, status);
}

export function rotuloStatusPedido(status: string): string {
  return rotulo(STATUS_PEDIDO, status);
}

/** Eventos são devolvidos pela API; o navegador nunca os infere. */
export function eventosDaConversa(
  eventos: EventoConversa[] | undefined,
): EventoConversa[] {
  return Array.isArray(eventos) ? eventos : [];
}

export function rotuloEvento(evento: EventoConversa): string {
  const tipo = typeof evento.type === 'string' ? evento.type : 'evento';
  const ator = typeof evento.actor === 'string' ? evento.actor : '—';
  const quando = formatarData(
    typeof evento.createdAt === 'string' ? evento.createdAt : null,
  );
  return `${tipo} · ${ator} · ${quando}`;
}
