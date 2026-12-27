import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { policies } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovaPolitica {
  category: string;
  costCenter?: string;
  maxAutoApproveCents: number;
  firstApprover: string;
  secondApprover: string;
  secondThresholdCents: number;
  recipientEmail: string;
}

function visaPolitica(politica: typeof policies.$inferSelect) {
  return {
    id: politica.id,
    category: politica.category,
    costCenter: politica.costCenter,
    maxAutoApproveCents: politica.maxAutoApproveCents,
    firstApprover: politica.firstApprover,
    secondApprover: politica.secondApprover,
    secondThresholdCents: politica.secondThresholdCents,
    recipientEmail: politica.recipientEmail,
    createdAt: politica.createdAt,
    updatedAt: politica.updatedAt,
  };
}

export async function criarPolitica(
  tx: TenantDb,
  tenantId: string,
  input: NovaPolitica,
) {
  const [criada] = await tx.insert(policies).values({
    id: uuidv7(),
    tenantId,
    category: input.category,
    costCenter: input.costCenter ?? null,
    maxAutoApproveCents: input.maxAutoApproveCents,
    firstApprover: input.firstApprover,
    secondApprover: input.secondApprover,
    secondThresholdCents: input.secondThresholdCents,
    recipientEmail: input.recipientEmail,
  }).onConflictDoNothing().returning();
  if (!criada) {
    throw new AppError(
      'INVALID_REQUEST',
      'Já existe política para esta categoria e centro de custo.',
    );
  }
  return visaPolitica(criada);
}

export async function listarPoliticas(tx: TenantDb, tenantId: string) {
  const registros = await tx.select().from(policies)
    .where(eq(policies.tenantId, tenantId))
    .orderBy(desc(policies.createdAt), desc(policies.id));
  return registros.map(visaPolitica);
}

/**
 * A política específica do centro de custo tem precedência sobre a política
 * genérica (cost_center nulo) do mesmo tenant e categoria.
 */
export async function buscarPolitica(
  tx: TenantDb,
  tenantId: string,
  category: string,
  costCenter: string,
) {
  const [politica] = await tx.select().from(policies)
    .where(and(
      eq(policies.tenantId, tenantId),
      eq(policies.category, category),
      or(eq(policies.costCenter, costCenter), isNull(policies.costCenter)),
    ))
    .orderBy(
      sql`case when ${policies.costCenter} = ${costCenter} then 0 else 1 end`,
      desc(policies.createdAt),
      desc(policies.id),
    )
    .limit(1);
  return politica;
}
