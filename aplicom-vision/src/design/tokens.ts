/** Tokens visuais publicados. Nenhum dado, tenant ou regra de negócio. */

export const colors = {
  surface: '#ffffff',
  surfaceMuted: '#f5f7fa',
  text: '#16202c',
  textMuted: '#5b6875',
  primary: '#0b5fff',
  primaryStrong: '#0846c4',
  onPrimary: '#ffffff',
  success: '#16794b',
  successSoft: '#e6f4ec',
  warning: '#946300',
  warningSoft: '#fff4d6',
  danger: '#b3261e',
  dangerSoft: '#fdecea',
  infoSoft: '#eef4ff',
  infoText: '#16202c',
  border: '#d8dee7',
  focus: '#b45309',
  focusOnDeep: '#ffbf47',
  deep: '#0b1b33',
  deepText: '#ffffff',
  mutedOnDeep: '#c4cfd9',
} as const;

export const spacing = {
  xs: '4px',
  sm: '8px',
  md: '16px',
  lg: '24px',
  xl: '32px',
  xxl: '48px',
} as const;

export const typography = {
  family: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  sizeSm: '0.875rem',
  sizeMd: '1rem',
  sizeLg: '1.25rem',
  sizeXl: '1.75rem',
  weightRegular: '400',
  weightMedium: '600',
  weightBold: '700',
  lineHeight: '1.5',
} as const;

export const radius = {
  sm: '4px',
  md: '8px',
  lg: '12px',
  pill: '999px',
} as const;

export const elevation = {
  none: 'none',
  low: '0 1px 2px rgba(22, 32, 44, 0.08)',
  medium: '0 6px 18px rgba(22, 32, 44, 0.12)',
} as const;

export const motion = {
  fast: '120ms',
  base: '160ms',
  ease: 'cubic-bezier(0.2, 0, 0, 1)',
} as const;

export const zIndex = {
  sticky: '5',
  skipLink: '10',
  menu: '20',
  overlay: '30',
} as const;

export const designTokens = {
  colors,
  spacing,
  typography,
  radius,
  elevation,
  motion,
  zIndex,
} as const;
