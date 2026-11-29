import { z } from 'zod';

/** Forma canônica: capability universal. */
export const CAPABILITY_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$/;

/** Trace-Id aceito no corpo e no cabeçalho (sem espaços nem controles). */
export const TRACE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

const commonFields = {
  tenant_id: z.uuid().optional(),
  application_id: z.string().min(1).optional(),
  parameters: z.record(z.string(), z.unknown()),
  idempotency_key: z.string().min(16).max(128).optional(),
  trace_id: z.string().regex(TRACE_ID_PATTERN).optional(),
};

export const capabilityRequestSchema = z.object({
  capability: z.string().regex(CAPABILITY_PATTERN),
  ...commonFields,
}).strict();

/** Forma legada do PRD 2026.V1, aceita por uma versão (D18). */
export const legacyRequestSchema = z.object({
  service_id: z.string().min(1),
  operation_id: z.string().min(1),
  ...commonFields,
}).strict();

export const executeRequestSchema = z.union([
  capabilityRequestSchema,
  legacyRequestSchema,
]);

export type CapabilityRequest = z.infer<typeof capabilityRequestSchema>;
export type LegacyRequest = z.infer<typeof legacyRequestSchema>;
export type ExecuteRequest = z.infer<typeof executeRequestSchema>;

export function isLegacyRequest(request: ExecuteRequest): request is LegacyRequest {
  return 'service_id' in request;
}

export function isCapabilityRequest(request: ExecuteRequest): request is CapabilityRequest {
  return 'capability' in request;
}
