/**
 * Nomes de classes dos componentes visuais. São aparência, não comportamento:
 * não existe estado de negócio, dado de tenant, API ou permissão aqui.
 */
export const visual = {
  button: 'cm-button',
  buttonPrimary: 'cm-button--primary',
  buttonQuiet: 'cm-button--quiet',
  buttonDanger: 'cm-button--danger',

  card: 'cm-card',
  cardHeader: 'cm-card__header',
  cardBody: 'cm-card__body',

  field: 'cm-field',
  label: 'cm-field__label',
  input: 'cm-input',
  inputCompacto: 'cm-input--compacto',
  select: 'cm-select',
  textarea: 'cm-textarea',

  table: 'cm-table',
  badge: 'cm-badge',
  badgeNeutral: 'cm-badge--neutral',
  badgeSuccess: 'cm-badge--success',
  badgeWarning: 'cm-badge--warning',
  badgeDanger: 'cm-badge--danger',

  alert: 'cm-alert',
  alertInfo: 'cm-alert--info',
  alertError: 'cm-alert--error',

  stack: 'cm-stack',
  inline: 'cm-inline',
  toolbar: 'cm-toolbar',
  muted: 'cm-muted',
  heading: 'cm-heading',
  list: 'cm-list',
  skipLink: 'cm-skip-link',
} as const;
