import type { TenantTransaction } from '../../db/tenant-transaction.js';
import { serviceUsage } from '../../db/schema.js';
import { newId } from '../../shared/ids.js';

type Tx = TenantTransaction;

/** Custo interno (o que a ERL paga) vs. valor alocado (o que é cobrado). */
export async function registrarUso(
  tx: Tx,
  input: {
    tenantId: string;
    appId: string;
    capabilityId: string;
    executionId: string;
    costInternalCents: number;
    chargeAllocatedCents: number;
  },
): Promise<void> {
  await tx.insert(serviceUsage).values({
    id: newId(),
    tenantId: input.tenantId,
    appId: input.appId,
    capabilityId: input.capabilityId,
    executionId: input.executionId,
    quantity: 1,
    costInternalCents: input.costInternalCents,
    chargeAllocatedCents: input.chargeAllocatedCents,
  });
}
