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
  tableDensa: 'cm-table--densa',
  tableInterativa: 'cm-table--interativa',
  tabelaScroll: 'cm-tabela-scroll',
  numero: 'cm-numero',
  badge: 'cm-badge',
  badgeNeutral: 'cm-badge--neutral',
  badgeSuccess: 'cm-badge--success',
  badgeWarning: 'cm-badge--warning',
  badgeDanger: 'cm-badge--danger',

  alert: 'cm-alert',
  alertInfo: 'cm-alert--info',
  alertError: 'cm-alert--error',
  alertSuccess: 'cm-alert--success',
  alertWarning: 'cm-alert--warning',

  fieldError: 'cm-field__error',
  detalhe: 'cm-detalhe',
  detalheItem: 'cm-detalhe__item',
  detalheRotulo: 'cm-detalhe__rotulo',
  detalheValor: 'cm-detalhe__valor',
  metricas: 'cm-metricas',
  metrica: 'cm-metrica',
  metricaRotulo: 'cm-metrica__rotulo',
  metricaValor: 'cm-metrica__valor',
  empty: 'cm-empty',
  loading: 'cm-loading',
  spinner: 'cm-spinner',
  skeleton: 'cm-skeleton',

  link: 'cm-link',
  menuAnchor: 'cm-menu-anchor',
  menu: 'cm-menu',
  menuItem: 'cm-menu__item',
  menuSeparator: 'cm-menu__separator',

  scrollSmooth: 'cm-scroll-smooth',

  stack: 'cm-stack',
  inline: 'cm-inline',
  toolbar: 'cm-toolbar',
  muted: 'cm-muted',
  heading: 'cm-heading',
  list: 'cm-list',
  skipLink: 'cm-skip-link',
} as const;
