import type { ErrorCode } from '../errors/codes.js';

export interface Quota {
  remaining: number;
  limit: number;
  reset_at: string;
}

export interface ErrorDetail {
  code: ErrorCode;
  message: string;
  retryable: boolean;
  details?: Record<string, unknown> | null;
}

export type ExecutionStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface ExecuteResponse {
  success: true;
  /** Identificador da execução no Core, para correlação pelo aplicativo. */
  execution_id: string;
  capability: string;
  operation_id?: string;
  status: ExecutionStatus;
  data: Record<string, unknown> | null;
  error: ErrorDetail | null;
  trace_id: string;
  connector_version: string | null;
  quota?: Quota;
  duration_ms?: number;
}

export interface ErrorResponse {
  success: false;
  error: ErrorDetail;
  trace_id: string;
}
