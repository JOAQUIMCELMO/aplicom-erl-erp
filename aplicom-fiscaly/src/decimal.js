import { CODIGOS_DE_ERRO, ErroFiscal } from './erros.js';

/**
 * Aritmética fiscal em centavos inteiros (BigInt).
 *
 * Regras:
 * - entrada monetária é string decimal com até 2 casas; `number` é recusado;
 * - nenhuma operação passa por ponto flutuante;
 * - arredondamento é explícito (`half-up`, metade para longe do zero);
 * - percentual aceita até 4 casas e a faixa é 0–100.
 */

const RE_MONETARIO = /^-?\d+(?:\.\d+)?$/;
const RE_PERCENTUAL = /^\d{1,3}(?:\.\d{1,4})?$/;
const RE_QUANTIDADE = /^\d+(?:\.\d{1,4})?$/;
const ESCALA_PERCENTUAL = 10_000n;
const DENOMINADOR_PERCENTUAL = 100n * ESCALA_PERCENTUAL;

/**
 * Converte string monetária em centavos inteiros.
 * @param {string} valor
 * @returns {bigint}
 */
export function centavosDe(valor) {
  if (typeof valor !== 'string') {
    throw new ErroFiscal(
      CODIGOS_DE_ERRO.VALOR_NAO_TEXTO,
      'valor monetário deve ser string decimal; number (ponto flutuante) é proibido',
      { recebido: typeof valor }
    );
  }
  const texto = valor.trim();
  if (!RE_MONETARIO.test(texto)) {
    throw new ErroFiscal(CODIGOS_DE_ERRO.VALOR_INVALIDO, 'valor monetário inválido', { valor });
  }
  if (texto.includes('.') && texto.split('.')[1].length > 2) {
    throw new ErroFiscal(CODIGOS_DE_ERRO.CASAS_DEMAIS, 'valor monetário aceita no máximo 2 casas', { valor });
  }
  const negativo = texto.startsWith('-');
  const semSinal = negativo ? texto.slice(1) : texto;
  const [inteiro, fracao = ''] = semSinal.split('.');
  const digitos = `${inteiro}${fracao.padEnd(2, '0')}`;
  const absoluto = BigInt(digitos);
  return negativo ? -absoluto : absoluto;
}

/**
 * Formata centavos inteiros como string decimal com 2 casas.
 * @param {bigint} centavos
 * @returns {string}
 */
export function formatarCentavos(centavos) {
  if (typeof centavos !== 'bigint') {
    throw new ErroFiscal(
      CODIGOS_DE_ERRO.VALOR_NAO_TEXTO,
      'centavos deve ser bigint',
      { recebido: typeof centavos }
    );
  }
  const negativo = centavos < 0n;
  const absoluto = negativo ? -centavos : centavos;
  const digitos = absoluto.toString().padStart(3, '0');
  const inteiro = digitos.slice(0, -2);
  const fracao = digitos.slice(-2);
  return `${negativo ? '-' : ''}${inteiro}.${fracao}`;
}

/**
 * Soma valores monetários em string, sem ponto flutuante.
 * @param {string[]} valores
 * @returns {string}
 */
export function somarValores(valores) {
  if (!Array.isArray(valores)) {
    throw new ErroFiscal(CODIGOS_DE_ERRO.VALOR_INVALIDO, 'somarValores espera um array de strings');
  }
  let total = 0n;
  for (const valor of valores) total += centavosDe(valor);
  return formatarCentavos(total);
}

/**
 * Converte percentual em unidades de 1/10000 (ex.: "7.5" -> 75000n).
 * @param {string} percentual
 * @returns {bigint}
 */
export function unidadesDePercentual(percentual) {
  if (typeof percentual !== 'string') {
    throw new ErroFiscal(
      CODIGOS_DE_ERRO.VALOR_NAO_TEXTO,
      'percentual deve ser string; number é proibido',
      { recebido: typeof percentual }
    );
  }
  const texto = percentual.trim();
  if (!RE_PERCENTUAL.test(texto)) {
    throw new ErroFiscal(CODIGOS_DE_ERRO.VALOR_INVALIDO, 'percentual inválido', { percentual });
  }
  if (texto.includes('.') && texto.split('.')[1].length > 4) {
    throw new ErroFiscal(CODIGOS_DE_ERRO.CASAS_DEMAIS, 'percentual aceita no máximo 4 casas', { percentual });
  }
  const [inteiro, fracao = ''] = texto.split('.');
  const unidades = BigInt(`${inteiro}${fracao.padEnd(4, '0')}`);
  if (unidades > 100n * ESCALA_PERCENTUAL) {
    throw new ErroFiscal(
      CODIGOS_DE_ERRO.PERCENTUAL_FORA_DA_FAIXA,
      'percentual deve estar entre 0 e 100',
      { percentual }
    );
  }
  return unidades;
}

/**
 * Aplica percentual a um valor monetário, com arredondamento half-up explícito.
 * @param {bigint|string} centavosOuValor
 * @param {string} percentual
 * @returns {string} valor monetário com 2 casas
 */
export function aplicarPercentual(centavosOuValor, percentual) {
  const centavos = typeof centavosOuValor === 'bigint'
    ? centavosOuValor
    : centavosDe(centavosOuValor);
  const unidades = unidadesDePercentual(percentual);
  const resultado = dividirArredondando(centavos * unidades, DENOMINADOR_PERCENTUAL);
  return formatarCentavos(resultado);
}

/**
 * Valida quantidade (até 4 casas) e devolve a forma canônica.
 * @param {string} quantidade
 * @returns {string}
 */
export function normalizarQuantidade(quantidade) {
  if (typeof quantidade !== 'string' || !RE_QUANTIDADE.test(quantidade.trim())) {
    throw new ErroFiscal(CODIGOS_DE_ERRO.VALOR_INVALIDO, 'quantidade inválida', { quantidade });
  }
  const [inteiro, fracao = ''] = quantidade.trim().split('.');
  const inteiroCanonico = inteiro.replace(/^0+(?=\d)/, '');
  const fracaoCanonica = fracao.replace(/0+$/, '');
  return fracaoCanonica ? `${inteiroCanonico}.${fracaoCanonica}` : inteiroCanonico;
}

/**
 * Divisão inteira com arredondamento half-up (metade para longe do zero).
 * @param {bigint} numerador
 * @param {bigint} denominador
 * @returns {bigint}
 */
export function dividirArredondando(numerador, denominador) {
  if (typeof numerador !== 'bigint' || typeof denominador !== 'bigint') {
    throw new ErroFiscal(
      CODIGOS_DE_ERRO.VALOR_NAO_TEXTO,
      'divisão exige bigint no numerador e no denominador',
      { numerador: typeof numerador, denominador: typeof denominador }
    );
  }
  if (denominador === 0n) {
    throw new ErroFiscal(CODIGOS_DE_ERRO.VALOR_INVALIDO, 'divisão por zero');
  }
  const negativo = (numerador < 0n) !== (denominador < 0n);
  const n = numerador < 0n ? -numerador : numerador;
  const d = denominador < 0n ? -denominador : denominador;
  const quociente = n / d;
  const resto = n % d;
  const arredondado = resto * 2n >= d ? quociente + 1n : quociente;
  return negativo ? -arredondado : arredondado;
}
