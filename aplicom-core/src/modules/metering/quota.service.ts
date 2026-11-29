import { and, eq } from 'drizzle-orm';
import type { Quota } from '@aplicom/base';
import type { TenantTransaction } from '../../db/tenant-transaction.js';
import { quotaCounters } from '../../db/schema.js';
import { AppError } from '../../shared/errors.js';
import { newId } from '../../shared/ids.js';

type Tx = TenantTransaction;

/** Janela mensal UTC compartilhada com a camada 2 do PDP. */
export function janelaAtual() {
  const agora = new Date();
  const inicio = new Date(
    Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1),
  );
  const fim = new Date(
    Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() + 1, 1),
  );
  return { inicio, fim };
}

export async function consumirQuota(
  tx: Tx,
  input: {
    tenantId: string;
    appId: string;
    capabilityId: string;
    limite: number;
  },
): Promise<Quota> {
  const { inicio, fim } = janelaAtual();

  const [counter] = await tx
    .select()
    .from(quotaCounters)
    .where(
      and(
        eq(quotaCounters.tenantId, input.tenantId),
        eq(quotaCounters.appId, input.appId),
        eq(quotaCounters.capabilityId, input.capabilityId),
        eq(quotaCounters.windowStart, inicio),
      ),
    )
    .limit(1);

  const usado = counter?.used ?? 0;
  if (usado >= input.limite) throw new AppError('QUOTA_EXCEEDED');

  if (counter) {
    await tx
      .update(quotaCounters)
      .set({ used: usado + 1 })
      .where(eq(quotaCounters.id, counter.id));
  } else {
    await tx.insert(quotaCounters).values({
      id: newId(),
      tenantId: input.tenantId,
      appId: input.appId,
      capabilityId: input.capabilityId,
      windowStart: inicio,
      windowEnd: fim,
      used: 1,
    });
  }

  return {
    remaining: input.limite - usado - 1,
    limit: input.limite,
    reset_at: (counter?.windowEnd ?? fim).toISOString(),
  };
}
