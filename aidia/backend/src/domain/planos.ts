import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { z } from 'zod';
import type { TenantDb } from '../db/client.js';
import { plans } from '../db/schema.js';
import { AppError } from '../errors.js';

export const planoSchema = z.object({
  code: z.string().trim().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
  requestLimit: z.number().int().positive().max(1_000_000),
  tokenLimit: z.number().int().positive().max(1_000_000_000),
  priceCents: z.number().int().nonnegative(),
  billingPeriod: z.enum(['mensal', 'anual']),
});

export type EntradaPlano = z.infer<typeof planoSchema>;

export interface Plano {
  id: string;
  code: string;
  name: string;
  description: string;
  requestLimit: number;
  tokenLimit: number;
  priceCents: number;
  billingPeriod: 'mensal' | 'anual';
  active: boolean;
}

function paraPlano(registro: typeof plans.$inferSelect): Plano {
  return {
    id: registro.id,
    code: registro.code,
    name: registro.name,
    description: registro.description,
    requestLimit: registro.requestLimit,
    tokenLimit: registro.tokenLimit,
    priceCents: registro.priceCents,
    billingPeriod: registro.billingPeriod as 'mensal' | 'anual',
    active: registro.active,
  };
}

export async function criarPlano(
  tx: TenantDb,
  tenantId: string,
  entrada: EntradaPlano,
): Promise<Plano> {
  const existente = await tx.select({ id: plans.id }).from(plans).where(and(
    eq(plans.tenantId, tenantId), eq(plans.code, entrada.code),
  )).limit(1);
  if (existente.length > 0) {
    throw new AppError('CODE_CONFLICT', 'Este código de plano já existe para a empresa.');
  }

  const [registro] = await tx.insert(plans).values({
    id: uuidv7(),
    tenantId,
    code: entrada.code,
    name: entrada.name,
    description: entrada.description,
    requestLimit: entrada.requestLimit,
    tokenLimit: entrada.tokenLimit,
    priceCents: entrada.priceCents,
    billingPeriod: entrada.billingPeriod,
    active: true,
  }).returning();
  return paraPlano(registro!);
}

export async function listarPlanos(
  tx: TenantDb,
  tenantId: string,
  incluirInativos = false,
): Promise<Plano[]> {
  const condicoes = [eq(plans.tenantId, tenantId)];
  if (!incluirInativos) condicoes.push(eq(plans.active, true));
  const registros = await tx.select().from(plans)
    .where(and(...condicoes))
    .orderBy(desc(plans.createdAt));
  return registros.map(paraPlano);
}

export async function obterPlano(
  tx: TenantDb,
  tenantId: string,
  planoId: string,
): Promise<Plano> {
  const [registro] = await tx.select().from(plans).where(and(
    eq(plans.tenantId, tenantId), eq(plans.id, planoId),
  )).limit(1);
  if (!registro) throw new AppError('NOT_FOUND', 'Plano não encontrado para a empresa.');
  return paraPlano(registro);
}
