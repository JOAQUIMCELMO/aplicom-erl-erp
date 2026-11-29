/** Fronteira interna de um conector. Nenhum segredo aparece neste contrato. */
export interface ConnectorContext {
  tenantId: string;
  appId: string;
  capabilityCode: string;
  operationCode: string;
  parameters: Record<string, unknown>;
  idempotencyKey?: string;
  timeoutMs: number;
  /** Sinal de cancelamento cooperativo quando o limite de tempo expira. */
  readonly signal?: AbortSignal;
}

export interface ConnectorResult {
  data: Record<string, unknown>;
  version: string;
}

export interface Connector {
  readonly code: string;
  execute(context: ConnectorContext): Promise<ConnectorResult>;
}
