/**
 * Formatação/normalização local de placa — função pura, sem consulta externa.
 * A validação, a vigência, a unicidade e a origem oficial são do backend.
 * Nenhuma marca ou modelo é inferido aqui.
 */

const LETRAS_CONVERSAO = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const;

export type FormaPlaca = 'mercosul' | 'cinza' | 'invalida';

/** Remove espaços, hífens, pontos e acentos; mantém somente letras e números. */
export function normalizarPlaca(valor: string | null | undefined): string {
  return String(valor ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 7);
}

/** Tabela oficial aplicada somente ao segundo número da placa cinza. */
export function letraMercosul(digito: string): string | null {
  return LETRAS_CONVERSAO[Number(digito)] ?? null;
}

export function formaDaPlaca(valor: string | null | undefined): FormaPlaca {
  const placa = normalizarPlaca(valor);
  if (/^[A-Z]{3}\d[A-Z]\d{2}$/.test(placa)) return 'mercosul';
  if (/^[A-Z]{3}\d{4}$/.test(placa)) return 'cinza';
  return 'invalida';
}

export function ehPlacaLegada(valor: string | null | undefined): boolean {
  return formaDaPlaca(valor) === 'cinza';
}

export function ehPlacaMercosul(valor: string | null | undefined): boolean {
  return formaDaPlaca(valor) === 'mercosul';
}

/**
 * Converte `ABC1234` em `ABC1C34`. Se a placa já estiver no padrão Mercosul,
 * ou não for cinza, devolve a forma normalizada — sem inventar validação.
 */
export function converterPlacaLegada(valor: string | null | undefined): string {
  const placa = normalizarPlaca(valor);
  if (!ehPlacaLegada(placa)) return placa;
  const letra = letraMercosul(placa[4] ?? '');
  if (!letra) return placa;
  return `${placa.slice(0, 4)}${letra}${placa.slice(5)}`;
}

/**
 * Apenas uma dica visual: A–J na quinta posição podem indicar conversão.
 * K–Z são combinações nativas e não recebem rótulo de origem: a origem
 * definitiva é o histórico gravado pelo backend.
 */
export function origemVisivelPlaca(valor: string | null | undefined): string {
  const placa = normalizarPlaca(valor);
  if (!ehPlacaMercosul(placa)) return '';
  const quinta = placa[4] ?? '';
  return /^[A-J]$/.test(quinta) ? 'Derivada de placa cinza' : '';
}

/** Apresentação; nunca substitui a validação do backend. */
export function formatarPlaca(valor: string | null | undefined): string {
  const placa = normalizarPlaca(valor);
  if (placa.length === 7) return `${placa.slice(0, 3)}-${placa.slice(3)}`;
  return placa;
}
