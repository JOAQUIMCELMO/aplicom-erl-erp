/**
 * Composição de telas: breakpoints, regiões do shell e densidade.
 * Nenhum conteúdo, dado ou comportamento de domínio.
 */

export const breakpoints = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
} as const;

export const shellRegions = {
  root: 'cm-shell',
  header: 'cm-shell__header',
  nav: 'cm-shell__nav',
  main: 'cm-shell__main',
  aside: 'cm-shell__aside',
  footer: 'cm-shell__footer',
} as const;

export const densities = {
  confortavel: 'cm-density--confortavel',
  compacta: 'cm-density--compacta',
} as const;

export const layout = {
  breakpoints,
  shellRegions,
  densities,
  container: 'cm-container',
  columns: 'cm-columns',
  column: 'cm-column',
  sections: 'cm-sections',
} as const;
