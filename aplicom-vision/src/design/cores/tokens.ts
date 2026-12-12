/**
 * Motor determinístico de tokens do COLOR STUDIO. Converte um ambiente
 * homologado em variáveis CSS publicadas, sem estado, preferência ou acesso
 * externo. As cores semânticas permanecem definidas em theme.css.
 */
import {
  AMBIENTES, CATEGORIAS, COLOR_STUDIO_VERSION, CORES_PUBLICADAS, obterAmbiente,
  type ModoAmbiente,
} from './ambientes.js';
import {
  BORDA_CLARA, BORDA_ESCURA, TEXTO_CLARO, TEXTO_CONTRASTE_CLARO,
  TEXTO_CONTRASTE_ESCURO, TEXTO_ESCURO, TEXTO_MUTADO_CLARO,
  TEXTO_MUTADO_ESCURO, contraste,
} from './matematica.js';
import {
  INFO_SOFT_FUNDO, blocoCss, tokensDeCores, type TokensPaleta,
} from './comum.js';

export interface TokensAmbiente extends TokensPaleta {
  ambienteId: string;
  nome: string;
  categoria: string;
}

/** Tokens de um ambiente/modo. Desconhecido ou modo inválido retorna undefined. */
export function tokensAmbiente(
  id: string,
  modo: ModoAmbiente = 'claro',
): TokensAmbiente | undefined {
  const ambiente = obterAmbiente(id);
  if (!ambiente || !ambiente.modos.includes(modo)) return undefined;

  return {
    ...tokensDeCores(
      ambiente.regra.principal.hex,
      ambiente.regra.secundaria.hex,
      ambiente.regra.impacto.hex,
      modo,
    ),
    ambienteId: ambiente.id,
    nome: ambiente.nome,
    categoria: ambiente.categoria,
  };
}

/** Todas as cores que o CSS publicado do COLOR STUDIO pode apresentar. */
export const CORES_COLOR_STUDIO: readonly string[] = [...new Set([
  ...CORES_PUBLICADAS,
  TEXTO_ESCURO, TEXTO_CLARO,
  TEXTO_CONTRASTE_ESCURO, TEXTO_CONTRASTE_CLARO,
  TEXTO_MUTADO_ESCURO, TEXTO_MUTADO_CLARO,
  BORDA_ESCURA, BORDA_CLARA,
  ...AMBIENTES.map((ambiente) => tokensDeCores(
    ambiente.regra.principal.hex,
    ambiente.regra.secundaria.hex,
    ambiente.regra.impacto.hex,
    'claro',
  ).impactoForte),
])];

export interface ParContraste {
  ambienteId: string;
  modo: ModoAmbiente;
  par: string;
  razao: number;
  minimo: number;
}

export interface RelatorioContrastes {
  pares: ParContraste[];
  violacoes: string[];
}

/**
 * Mede os pares realmente compostos pelo CSS publicado, em vez de confiar no
 * contraste declarado pelo consumidor. Nenhum ambiente entra no catálogo sem
 * passar por aqui.
 */
export function medirContrastesColorStudio(): RelatorioContrastes {
  const pares: ParContraste[] = [];

  for (const ambiente of AMBIENTES) {
    for (const modo of ambiente.modos) {
      const tokens = tokensAmbiente(ambiente.id, modo)!;
      const observacoes: readonly (readonly [string, string, string, number])[] = [
        ['texto/principal', tokens.texto, tokens.principal, 4.5],
        ['texto/secundaria', tokens.textoEmSecundaria, tokens.secundaria, 4.5],
        ['texto/impacto', tokens.textoEmImpacto, tokens.impacto, 4.5],
        ['texto/impacto-forte', tokens.textoEmImpacto, tokens.impactoForte, 4.5],
        ['texto/info-soft', tokens.textoInfo, INFO_SOFT_FUNDO, 4.5],
        ['texto-muted/principal', tokens.textoMuted, tokens.principal, 4.5],
        ['texto-muted/secundaria', tokens.textoMutedEmSecundaria, tokens.secundaria, 4.5],
        ['foco/principal', tokens.focoPrincipal, tokens.principal, 3],
        ['foco/secundaria', tokens.focoSecundaria, tokens.secundaria, 3],
        ['foco/impacto', tokens.focoImpacto, tokens.impacto, 3],
        ['foco/info-soft', tokens.focoInfo, INFO_SOFT_FUNDO, 3],
      ];
      for (const [par, texto, fundo, minimo] of observacoes) {
        pares.push({
          ambienteId: ambiente.id,
          modo,
          par,
          razao: contraste(texto, fundo),
          minimo,
        });
      }
    }
  }

  return {
    pares,
    violacoes: pares
      .filter((item) => item.razao < item.minimo)
      .map((item) => `${item.ambienteId}/${item.modo} ${item.par}: `
        + `${item.razao.toFixed(2)}:1 abaixo de ${item.minimo}:1`),
  };
}

/**
 * Regras estáticas aplicadas sobre os blocos gerados. Cada ambiente publica
 * apenas variáveis --apc-*; aqui elas são ligadas aos contextos renderizados
 * pelo shell, pelo card e pelos componentes, sem tocar theme.css.
 */
const REGRAS_LEITURA = [
  '[data-apc-ambiente] {',
  '  --cm-on-primary: var(--apc-texto-em-impacto);',
  '  --cm-text-em-muted: var(--apc-texto-em-secundaria);',
  '  --cm-text-muted-em-muted: var(--apc-texto-muted-em-secundaria);',
  '  --cm-info-text: var(--apc-texto-info);',
  '  --cm-focus: var(--apc-foco-secundaria);',
  '}',
  '',
  '/* A casca e o conteúdo usam a secundária como fundo predominante. */',
  '[data-apc-ambiente].cm-shell {',
  '  color: var(--cm-text-em-muted);',
  '  background: var(--cm-surface-muted);',
  '}',
  '',
  '[data-apc-ambiente] .cm-shell__main {',
  '  color: var(--cm-text-em-muted);',
  '  background: var(--cm-surface-muted);',
  '}',
  '',
  '/* Superfícies --cm-surface mantêm o texto derivado da principal. */',
  '[data-apc-ambiente] .cm-shell__footer,',
  '[data-apc-ambiente] .cm-card,',
  '[data-apc-ambiente] .cm-alert:not(.cm-alert--error) {',
  '  color: var(--cm-text);',
  '}',
  '',
  '/* Cabeçalho e navegação vivem sobre a faixa profunda do shell. */',
  '[data-apc-ambiente] .cm-shell__header,',
  '[data-apc-ambiente] .cm-shell__nav {',
  '  color: var(--cm-deep-text);',
  '}',
  '',
  '[data-apc-ambiente] .cm-badge:not(.cm-badge--success):not(.cm-badge--warning):not(.cm-badge--danger) {',
  '  color: var(--cm-text-em-muted);',
  '  background: var(--cm-surface-muted);',
  '}',
  '',
  '[data-apc-ambiente] .cm-shell__main .cm-muted {',
  '  color: var(--cm-text-muted-em-muted);',
  '}',
  '',
  '[data-apc-ambiente] .cm-card .cm-muted {',
  '  color: var(--cm-text-muted);',
  '}',
  '',
  '[data-apc-ambiente] .cm-button--primary {',
  '  color: var(--cm-on-primary);',
  '}',
  '',
  '[data-apc-ambiente] .cm-alert.cm-alert--info {',
  '  color: var(--cm-info-text);',
  '}',
  '',
  '/* O indicador de foco é medido contra o fundo de cada contexto. */',
  '[data-apc-ambiente] .cm-shell__header :focus-visible,',
  '[data-apc-ambiente] .cm-shell__nav :focus-visible {',
  '  outline-color: var(--cm-focus-on-deep);',
  '}',
  '',
  '[data-apc-ambiente] .cm-shell__footer :focus-visible,',
  '[data-apc-ambiente] .cm-card :focus-visible,',
  '[data-apc-ambiente] .cm-input:focus-visible,',
  '[data-apc-ambiente] .cm-select:focus-visible,',
  '[data-apc-ambiente] .cm-textarea:focus-visible,',
  '[data-apc-ambiente] .cm-button:not(.cm-button--primary):focus-visible {',
  '  outline-color: var(--apc-foco-principal);',
  '}',
  '',
  '[data-apc-ambiente] .cm-button--primary:focus-visible {',
  '  outline-color: var(--apc-foco-impacto);',
  '}',
  '',
  '[data-apc-ambiente] .cm-alert--info :focus-visible {',
  '  outline-color: var(--apc-foco-info);',
  '}',
].join('\n');

/** CSS completo e determinístico: 51 ambientes × 2 modos, sem repetição. */
export function cssAmbientes(): string {
  const relatorio = medirContrastesColorStudio();
  if (relatorio.violacoes.length > 0) {
    throw new Error(`COLOR STUDIO reprovado no contraste: ${relatorio.violacoes[0]}`);
  }

  const blocos = AMBIENTES.flatMap((ambiente) => ambiente.modos.map(
    (modo) => blocoCss(ambiente.id, tokensAmbiente(ambiente.id, modo)!),
  ));
  return [
    `/* APLICOM COLOR STUDIO v${COLOR_STUDIO_VERSION} — ${AMBIENTES.length} ambientes, `
    + `${CATEGORIAS.length} categorias. Arquivo gerado; não editar. */`,
    '',
    ...blocos.flatMap((texto, indice) => (indice === 0 ? [texto] : ['', texto])),
    '',
    REGRAS_LEITURA,
    '',
  ].join('\n');
}
