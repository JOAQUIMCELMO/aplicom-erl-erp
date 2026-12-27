import { and, eq, gte, lte } from 'drizzle-orm';
import type { TenantDb } from '../db/client.js';
import { deliveries, zones } from '../db/schema.js';

export type Agrupamento = 'status' | 'zone' | 'day';

export async function relatorioEntregas(
  tx: TenantDb, tenantId: string, inicio: Date, fim: Date, groupBy: Agrupamento,
) {
  const linhas = await tx.select({
    status: deliveries.status,
    zoneCode: zones.code,
    createdAt: deliveries.createdAt,
  }).from(deliveries)
    .innerJoin(zones, eq(deliveries.zoneId, zones.id))
    .where(and(
      eq(deliveries.tenantId, tenantId),
      gte(deliveries.createdAt, inicio),
      lte(deliveries.createdAt, fim),
    ));

  const contadores = new Map<string, number>();
  for (const linha of linhas) {
    const chave = groupBy === 'status'
      ? linha.status
      : groupBy === 'zone'
        ? linha.zoneCode
        : linha.createdAt.toISOString().slice(0, 10);
    contadores.set(chave, (contadores.get(chave) ?? 0) + 1);
  }

  return {
    groupBy,
    deliveryCount: linhas.length,
    groups: [...contadores.entries()]
      .map(([chave, count]) => ({ key: chave, count }))
      .sort((a, b) => a.key.localeCompare(b.key)),
  };
}
