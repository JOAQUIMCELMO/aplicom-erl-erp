import { AppError } from '../errors.js';

/**
 * Resolução oficial: placa Mercosul brasileira LLLNLNN (3 letras, 1 número,
 * 1 letra, 2 números), fundo branco, faixa azul e QR Code. A placa cinza
 * legada é LLLNNNN. Na conversão, SOMENTE o 2º número vira letra pela tabela
 * 0→A, 1→B, ..., 9→J (ABC1234 → ABC1C34). A letra na 5ª posição entre A e J
 * identifica uma convertida; K–Z são combinações nativas sem origem cinza.
 */
export const REGEX_PLACA_LEGADA = /^[A-Z]{3}[0-9]{4}$/;
export const REGEX_PLACA_MERCOSUL = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/;
export const REGRA_CONVERSAO = 'SEGUNDO_NUMERO_PARA_LETRA_0A_9J';

const LETRAS_CONVERSAO = 'ABCDEFGHIJ';

export type TipoPlaca = 'legada' | 'mercosul';

export interface PlacaAnalisada {
  placa: string;
  tipo: TipoPlaca;
  /** Placa cinza da qual uma Mercosul A–J foi convertida. Nula para K–Z. */
  origemLegada: string | null;
  /** Verdadeiro quando a 5ª posição é A–J (placa convertida). */
  convertida: boolean;
}

function erroDeFormato(valor: string): AppError {
  return new AppError('PLATE_NOT_VALID', 'A placa informada não é válida.', {
    placa: valor,
    formatosAceitos: ['LLLNNNN', 'LLLNLNN'],
  });
}

/** Trim, maiúsculas e remoção de hífen/espaço. Qualquer outro caractere falha. */
export function normalizarPlaca(valor: string): string {
  const texto = valor.trim().toUpperCase().replace(/[-\s]/g, '');
  if (!/^[A-Z0-9]+$/.test(texto)) throw erroDeFormato(valor);
  return texto;
}

export function analisarPlaca(valor: string): PlacaAnalisada {
  const placa = normalizarPlaca(valor);

  if (REGEX_PLACA_LEGADA.test(placa)) {
    return { placa, tipo: 'legada', origemLegada: null, convertida: false };
  }

  if (REGEX_PLACA_MERCOSUL.test(placa)) {
    const quinta = placa[4] ?? '';
    const indice = LETRAS_CONVERSAO.indexOf(quinta);
    if (indice >= 0) {
      const origemLegada = `${placa.slice(0, 4)}${indice}${placa.slice(5)}`;
      return { placa, tipo: 'mercosul', origemLegada, convertida: true };
    }
    // K–Z: combinação nativa, sem placa cinza equivalente.
    return { placa, tipo: 'mercosul', origemLegada: null, convertida: false };
  }

  throw erroDeFormato(valor);
}

/** Converte deterministicamente uma placa cinza: ABC1234 → ABC1C34. */
export function converterPlacaLegada(valor: string): string {
  const analisada = analisarPlaca(valor);
  if (analisada.tipo !== 'legada') {
    throw new AppError(
      'PLATE_NOT_VALID',
      'Somente placas cinzas no formato LLLNNNN podem ser convertidas.',
    );
  }
  const digito = Number(analisada.placa[4]);
  return `${analisada.placa.slice(0, 4)}${LETRAS_CONVERSAO[digito]}${analisada.placa.slice(5)}`;
}

/**
 * Formas que representam a mesma placa física. Usada tanto na unicidade
 * (conflito se qualquer forma já existir no tenant) quanto na busca unificada.
 */
export function formasEquivalentes(valor: string): string[] {
  const analisada = analisarPlaca(valor);
  const formas = [analisada.placa];
  if (analisada.origemLegada) {
    formas.push(analisada.origemLegada);
  } else if (analisada.tipo === 'legada') {
    formas.push(converterPlacaLegada(analisada.placa));
  }
  return Array.from(new Set(formas));
}
