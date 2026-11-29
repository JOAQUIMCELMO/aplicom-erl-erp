/** Formatos devolvidos pela API do APLICOM IAVENDAI. Apresentação, sem regra de negócio. */

export interface Saude {
  status: string;
  app: string;
}

export interface Organizacao {
  id: string;
  code: string;
  name: string;
  tenantId: string;
  createdAt: string;
}

export interface EstruturaOrganizacional {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  tenantId: string;
  createdAt: string;
}

export type CentroCusto = EstruturaOrganizacional;
export type Departamento = EstruturaOrganizacional;

export interface Conta {
  id: string;
  code: string;
  name: string;
  type: string;
  parentId: string | null;
  active: boolean;
  tenantId: string;
  createdAt: string;
  [chave: string]: unknown;
}

export interface Reclassificacao {
  id: string;
  accountId: string;
  oldCode: string;
  newCode: string;
  validFrom: string;
  validTo: string | null;
  actor: string;
}

export interface LinhaLancamento {
  id?: string;
  accountId: string;
  debitCents: number;
  creditCents: number;
}

export interface Lancamento {
  id: string;
  entryDate: string;
  description: string;
  status: string;
  periodId: string | null;
  totalDebitCents: number;
  totalCreditCents: number;
  createdAt: string;
  /** Linhas são devolvidas pela leitura detalhada; nunca inferidas no navegador. */
  lines?: LinhaLancamento[];
  reversesEntryId?: string | null;
  [chave: string]: unknown;
}

export interface ItemEstoque {
  id: string;
  sku: string;
  description: string;
  unitCostCents: number;
  createdAt: string;
}

export interface LocalEstoque {
  id: string;
  code: string;
  description: string;
  createdAt: string;
}

export type TipoMovimento = 'entry' | 'exit' | 'transfer';

export interface MovimentoEstoque {
  id: string;
  itemId: string;
  locationId: string;
  kind: TipoMovimento;
  quantity: number;
  balanceAfter: number;
  createdAt: string;
}

export interface SaldoEstoque {
  itemId: string;
  locationId: string;
  quantityOnHand: number;
}

export interface LinhaExtrato {
  id: string;
  statementDate: string;
  description: string;
  amountCents: number;
  externalReference: string;
  reconciled: boolean;
  createdAt: string;
}

export interface Conciliacao {
  id: string;
  statementLineId: string;
  journalLineId: string;
  status: string;
  differenceCents: number;
  createdAt?: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface NotificacaoFechamento {
  executionId: string;
  traceId: string;
  connectorVersion?: string | null;
  idempotencyKey?: string | null;
}

export interface Periodo {
  id: string;
  code: string;
  startsAt: string;
  endsAt: string;
  closedAt: string | null;
  createdAt?: string;
  notifications?: NotificacaoFechamento[];
  [chave: string]: unknown;
}

export interface RelatorioBalanco {
  periodId: string;
  totalDebitCents: number;
  totalCreditCents: number;
  accounts: Array<{
    accountId: string;
    code: string;
    name: string;
    balanceCents: number;
  }>;
  generatedAt: string;
}

export interface RelatorioResultado {
  periodId: string;
  revenuesCents: number;
  expensesCents: number;
  resultCents: number;
  generatedAt: string;
}

export interface RelatorioFluxo {
  periodId: string;
  inflowsCents: number;
  outflowsCents: number;
  netCents: number;
  generatedAt: string;
}

export interface Contadores {
  contas: number;
  lancamentos: number;
  itensEstoque: number;
  periodos: number;
}

export interface PreferenciaVisual {
  ambiente: string | null;
  modo: 'claro' | 'escuro';
  origem: 'aplicativo' | 'empresa' | 'usuario' | 'padrao';
  escopoEscrita: 'aplicativo' | 'usuario';
}
