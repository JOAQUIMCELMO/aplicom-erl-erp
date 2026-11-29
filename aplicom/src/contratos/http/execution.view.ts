import type { ErrorDetail } from './execute.response.js';
import type { ExecutionStatus } from './execute.response.js';

export interface ExecutionView {
  execution_id: string;
  capability: string;
  status: ExecutionStatus;
  created_at: string;
  started_at?: string | null;
  finished_at?: string | null;
  connector_version?: string | null;
  attempt?: number;
  data?: Record<string, unknown> | null;
  input_redacted?: Record<string, unknown> | null;
  error?: ErrorDetail | null;
  trace_id?: string;
}
