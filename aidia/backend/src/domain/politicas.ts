import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { taskPolicies } from '../db/schema.js';

export interface EntradaPolitica {
  appCode: string;
  taskType: string;
  maxSteps: number;
  maxCostCents: number;
  alertPct: number;
}

export async function definirPolitica(
  tx: TenantDb,
  tenantId: string,
  entrada: EntradaPolitica,
) {
  const [politica] = await tx.insert(taskPolicies).values({
    id: uuidv7(),
    tenantId,
    appCode: entrada.appCode,
    taskType: entrada.taskType,
    maxSteps: entrada.maxSteps,
    maxCostCents: entrada.maxCostCents,
    alertPct: entrada.alertPct,
  }).onConflictDoUpdate({
    target: [taskPolicies.tenantId, taskPolicies.appCode, taskPolicies.taskType],
    set: {
      maxSteps: entrada.maxSteps,
      maxCostCents: entrada.maxCostCents,
      alertPct: entrada.alertPct,
      updatedAt: new Date(),
    },
  }).returning();
  return politica;
}

export async function listarPoliticas(tx: TenantDb, tenantId: string) {
  return tx.select().from(taskPolicies)
    .where(eq(taskPolicies.tenantId, tenantId));
}

export async function obterPolitica(
  tx: TenantDb,
  tenantId: string,
  appCode: string,
  taskType: string,
) {
  const [politica] = await tx.select().from(taskPolicies).where(and(
    eq(taskPolicies.tenantId, tenantId),
    eq(taskPolicies.appCode, appCode),
    eq(taskPolicies.taskType, taskType),
  )).limit(1);
  return politica ?? null;
}
