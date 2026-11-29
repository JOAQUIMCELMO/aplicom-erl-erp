/** Matemática de cor pura: nenhum dado de tenant, acesso externo ou estado entra aqui. */

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function converterHex(hex: string): Rgb {
  const texto = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(texto)) {
    throw new Error('Cor inválida: use HEX de seis dígitos.');
  }
  return {
    r: parseInt(texto.slice(0, 2), 16),
    g: parseInt(texto.slice(2, 4), 16),
    b: parseInt(texto.slice(4, 6), 16),
  };
}

function formatarHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b]
    .map((canal) => Math.max(0, Math.min(255, Math.round(canal))).toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase();
}

function limitar(canal: number): number {
  return Math.max(0, Math.min(255, canal));
}

/**
 * Modo escuro é uma variação determinística do mesmo ambiente homologado,
 * não uma nova paleta. Cores claras escurecem bastante; cores já escuras
 * escurecem de forma suave. A cor de impacto permanece intacta para preservar
 * a hierarquia de ação.
 */
export function varianteEscura(hex: string): string {
  const { r, g, b } = converterHex(hex);
  const luminancia = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const fator = luminancia >= 128 ? 0.22 : 0.55;
  return formatarHex({
    r: limitar(r * fator),
    g: limitar(g * fator),
    b: limitar(b * fator),
  });
}

function luminanciaRelativa(hex: string): number {
  const canais = [converterHex(hex).r, converterHex(hex).g, converterHex(hex).b]
    .map((valor) => {
      const normalizado = valor / 255;
      return normalizado <= 0.03928
        ? normalizado / 12.92
        : ((normalizado + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
}

/** Razão de contraste WCAG entre duas cores, sem arredondamento oculto. */
export function contraste(primeira: string, segunda: string): number {
  const a = luminanciaRelativa(primeira);
  const b = luminanciaRelativa(segunda);
  const clara = Math.max(a, b);
  const escura = Math.min(a, b);
  return (clara + 0.05) / (escura + 0.05);
}

export const TEXTO_ESCURO = '#16202C';
export const TEXTO_CLARO = '#F7FAFC';
/** Par extremo usado quando os tons brandos não alcançam 4,5:1. */
export const TEXTO_CONTRASTE_ESCURO = '#000000';
export const TEXTO_CONTRASTE_CLARO = '#FFFFFF';
export const TEXTO_MUTADO_ESCURO = '#5B6875';
export const TEXTO_MUTADO_CLARO = '#C4CFD9';
export const BORDA_ESCURA = '#D8DEE7';
export const BORDA_CLARA = '#3A4A5C';

/** Escolhe, entre as duas cores de texto publicadas, a de maior contraste. */
export function corTexto(fundo: string): string {
  return contraste(fundo, TEXTO_ESCURO) >= contraste(fundo, TEXTO_CLARO)
    ? TEXTO_ESCURO
    : TEXTO_CLARO;
}

export function corTextoMuted(fundo: string): string {
  return contraste(fundo, TEXTO_MUTADO_ESCURO) >= contraste(fundo, TEXTO_MUTADO_CLARO)
    ? TEXTO_MUTADO_ESCURO
    : TEXTO_MUTADO_CLARO;
}

/** Texto secundário: mantém o tom brando quando possível e reforça se preciso. */
export function corTextoMutedSeguro(fundo: string): string {
  const brando = contraste(fundo, TEXTO_MUTADO_ESCURO) >= contraste(fundo, TEXTO_MUTADO_CLARO)
    ? TEXTO_MUTADO_ESCURO
    : TEXTO_MUTADO_CLARO;
  return contraste(fundo, brando) >= 3 ? brando : corTextoContraste(fundo);
}

export function corBorda(fundo: string): string {
  return contraste(fundo, TEXTO_ESCURO) >= contraste(fundo, TEXTO_CLARO)
    ? BORDA_ESCURA
    : BORDA_CLARA;
}

/** Contraste efetivo do texto escolhido sobre a superfície predominante. */
export function contrasteTexto(fundo: string): number {
  return contraste(fundo, corTexto(fundo));
}

/**
 * Escolhe o indicador de foco com maior contraste mínimo entre todos os fundos
 * informados. Só usa as cores de texto já publicadas pelo padrão: nenhuma cor
 * nova entra no catálogo e o resultado é determinístico.
 */
/**
 * Garante 4,5:1 para qualquer fundo: entre preto e branco sempre existe uma
 * opção acima do mínimo WCAG, sem depender da tonalidade intermediária.
 */
export function corTextoContraste(fundo: string): string {
  return contraste(fundo, TEXTO_CONTRASTE_ESCURO) >= contraste(fundo, TEXTO_CONTRASTE_CLARO)
    ? TEXTO_CONTRASTE_ESCURO
    : TEXTO_CONTRASTE_CLARO;
}

export function corFoco(fundos: readonly string[]): string {
  const candidatos = [TEXTO_ESCURO, TEXTO_CLARO];
  return candidatos.reduce((melhor, candidato) => {
    const minimo = Math.min(...fundos.map((fundo) => contraste(candidato, fundo)));
    const melhorMinimo = Math.min(...fundos.map((fundo) => contraste(melhor, fundo)));
    return minimo > melhorMinimo ? candidato : melhor;
  }, candidatos[0]);
}
