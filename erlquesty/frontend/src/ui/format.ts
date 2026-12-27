import type {
  EventoFormulario, Pergunta, TipoPergunta,
} from '../types.js';

const dataHora = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export function formatarData(valor: string | null | undefined): string {
  if (!valor) return '—';
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? '—' : dataHora.format(data);
}

const TIPO_PERGUNTA: Record<string, string> = {
  text: 'Texto livre',
  single_choice: 'Escolha única',
  multiple_choice: 'Múltipla escolha',
  scale: 'Escala',
};

const STATUS_FORMULARIO: Record<string, string> = {
  draft: 'Rascunho',
  published: 'Publicado (ambiente interno)',
  closed: 'Encerrado',
};

function rotulo(tabela: Record<string, string>, valor: string): string {
  return tabela[valor] ?? valor;
}

export function rotuloTipoPergunta(tipo: string): string {
  return rotulo(TIPO_PERGUNTA, tipo);
}

export function rotuloStatusFormulario(status: string): string {
  return rotulo(STATUS_FORMULARIO, status);
}

/** Eventos são devolvidos pela API; o navegador nunca os infere. */
export function eventosDoFormulario(
  eventos: EventoFormulario[] | undefined,
): EventoFormulario[] {
  return Array.isArray(eventos) ? eventos : [];
}

export function rotuloEvento(evento: EventoFormulario): string {
  const tipo = typeof evento.type === 'string' ? evento.type : 'evento';
  const ator = typeof evento.actor === 'string' && evento.actor
    ? evento.actor : '—';
  return `${tipo} · ${ator} · ${formatarData(evento.createdAt)}`;
}

/** Opções digitadas pelo gestor, separadas por vírgula. Nenhuma regra de domínio aqui. */
export function opcoesDe(valor: string | null | undefined): string[] {
  return String(valor ?? '')
    .split(',')
    .map((parte) => parte.trim())
    .filter((parte) => parte.length > 0);
}

/** Posição opcional: vazia significa "sem posição informada". */
export function posicaoDe(valor: string | number | null | undefined): number | undefined {
  if (valor === null || valor === undefined) return undefined;
  const texto = String(valor).trim();
  if (!texto) return undefined;
  if (!/^\d+$/.test(texto)) return Number.NaN;
  const numero = Number(texto);
  return Number.isSafeInteger(numero) ? numero : Number.NaN;
}

/** Normaliza apenas o valor digitado no formulário, conforme o tipo da pergunta. */
export function valorDaResposta(
  pergunta: Pick<Pergunta, 'type'>,
  valor: string,
): unknown {
  const tipo = pergunta.type as TipoPergunta;
  if (tipo === 'multiple_choice') {
    return valor.split(',').map((parte) => parte.trim()).filter(Boolean);
  }
  if (tipo === 'scale') {
    const numero = Number(valor.trim());
    return Number.isFinite(numero) ? numero : valor;
  }
  return valor;
}

/** Distribuição agregada devolvida pela API, sem dado de participante. */
export function distribuicaoComoTexto(distribuicao: unknown): string {
  if (distribuicao === null || distribuicao === undefined) return '—';
  if (Array.isArray(distribuicao)) {
    return distribuicao.length > 0
      ? distribuicao.map((item) => String(item)).join(', ')
      : '—';
  }
  if (typeof distribuicao === 'object') {
    const entradas = Object.entries(distribuicao as Record<string, unknown>)
      .map(([chave, valor]) => `${chave}: ${String(valor)}`);
    return entradas.length > 0 ? entradas.join(' · ') : '—';
  }
  return String(distribuicao);
}
