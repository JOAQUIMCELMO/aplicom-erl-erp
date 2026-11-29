import type { TenantTransaction } from '../../db/tenant-transaction.js';
import { auditLogs } from '../../db/schema.js';
import { newId } from '../../shared/ids.js';

type ActorType = 'user' | 'app' | 'admin' | 'system';
type Tx = TenantTransaction;

export interface EventoAuditoriaInput {
  tenantId: string;
  actorType: ActorType;
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string;
  traceId: string;
  after: Record<string, unknown>;
}

/** D20: append-only, retenção fixa de 5 anos (1825 dias). */
export async function registrarEvento(
  tx: Tx,
  input: EventoAuditoriaInput,
): Promise<void> {
  await tx.insert(auditLogs).values({
    id: newId(),
    tenantId: input.tenantId,
    actorType: input.actorType,
    actorId: input.actorId,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    after: input.after,
    traceId: input.traceId,
  });
}

export async function registrarExecucao(
  tx: Tx,
  input: Omit<EventoAuditoriaInput, 'entityType'>,
): Promise<void> {
  await registrarEvento(tx, { ...input, entityType: 'execution' });
}
