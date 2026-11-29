import type {
  ErrorCode,
  ErrorDetail,
  ErrorResponse,
  ExecuteResponse,
  ExecutionStatus,
  Quota,
} from '@aplicom/base';
import { AppError } from './errors.js';

export function successEnvelope(input: {
  executionId: string;
  capability: string;
  operationId?: string;
  status: ExecutionStatus;
  data?: Record<string, unknown> | null;
  traceId: string;
  connectorVersion?: string | null;
  quota?: Quota;
  durationMs?: number;
}): ExecuteResponse {
  return {
    success: true,
    execution_id: input.executionId,
    capability: input.capability,
    operation_id: input.operationId,
    status: input.status,
    data: input.data ?? null,
    error: null,
    trace_id: input.traceId,
    connector_version: input.connectorVersion ?? null,
    quota: input.quota,
    duration_ms: input.durationMs,
  };
}

export function errorDetail(error: AppError): ErrorDetail {
  return error.toDetail();
}

export function errorEnvelope(
  code: ErrorCode,
  traceId: string,
  options: { message?: string; details?: Record<string, unknown> } = {},
): ErrorResponse {
  return {
    success: false,
    error: new AppError(code, options).toDetail(),
    trace_id: traceId,
  };
}
