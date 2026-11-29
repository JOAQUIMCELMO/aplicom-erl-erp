/**
 * Paletas personalizadas: o mesmo motor dos ambientes oficiais aplicado a
 * três cores informadas pelo aplicativo consumidor. Nada é persistido aqui;
 * o identificador e as cores pertencem ao tenant do consumidor.
 */
import type { ModoAmbiente } from './ambientes.js';
import { blocoCss, tokensDeCores, type TokensPaleta } from './comum.js';
import { contrasteTexto, varianteEscura } from './matematica.js';

export interface CoresPersonalizadas {
  principal: string;
  secundaria: string;
  impacto: string;
}

export interface ResultadoValidacaoPaleta {
  valida: boolean;
  problemas: string[];
}

/** Id seguro para seletor CSS; o consumidor persiste este valor. */
export const PADRAO_ID_PERSONALIZADO = /^APC-CUSTOM-[A-Z0-9_-]{1,32}$/;

const HEX = /^#[0-9A-F]{6}$/;

function normalizar(valor: string): string {
  return valor.trim().toUpperCase();
}

export function validarIdPersonalizado(id: string): boolean {
  return PADRAO_ID_PERSONALIZADO.test(id);
}

/** Valida HEX e o contraste da cor de texto sobre a superfície do modo. */
export function validarPaletaPersonalizada(
  cores: CoresPersonalizadas,
  modo: ModoAmbiente = 'claro',
): ResultadoValidacaoPaleta {
  const problemas: string[] = [];
  const campos: readonly (keyof CoresPersonalizadas)[] = ['principal', 'secundaria', 'impacto'];

  for (const campo of campos) {
    const valor = cores?.[campo];
    if (typeof valor !== 'string' || !HEX.test(normalizar(valor))) {
      problemas.push(`${campo} deve ser HEX de seis dígitos.`);
    }
  }
  if (problemas.length > 0) return { valida: false, problemas };

  const fundo = modo === 'escuro'
    ? varianteEscura(normalizar(cores.principal))
    : normalizar(cores.principal);
  if (contrasteTexto(fundo) < 4.5) {
    problemas.push('A cor principal não permite texto com contraste de 4,5:1 neste modo.');
  }

  return { valida: problemas.length === 0, problemas };
}

/** Tokens determinísticos de uma paleta personalizada validada. */
export function tokensPersonalizados(
  cores: CoresPersonalizadas,
  modo: ModoAmbiente = 'claro',
): TokensPaleta {
  const resultado = validarPaletaPersonalizada(cores, modo);
  if (!resultado.valida) {
    throw new Error(`Paleta personalizada inválida: ${resultado.problemas.join(' ')}`);
  }
  return tokensDeCores(
    normalizar(cores.principal),
    normalizar(cores.secundaria),
    normalizar(cores.impacto),
    modo,
  );
}

/** Bloco CSS publicado pelo serviço, com id seguro e sem sobrescrever semânticos. */
export function cssPaletaPersonalizada(
  id: string,
  cores: CoresPersonalizadas,
  modo: ModoAmbiente = 'claro',
): string {
  if (!validarIdPersonalizado(id)) {
    throw new Error('Id inválido: use APC-CUSTOM- seguido de até 32 caracteres A-Z, 0-9, _ ou -.');
  }
  return blocoCss(id, tokensPersonalizados(cores, modo));
}
