import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import { deliveryOptions, zones } from '../db/schema.js';
import { AppError } from '../errors.js';

/** O Drizzle 0.44 encapsula SQLSTATE em `cause`: trate recursivamente. */
export function conflitoDeCodigo(erro: unknown, profundidade = 0): boolean {
  if (profundidade > 5 || typeof erro !== 'object' || erro === null) return false;
  const candidato = erro as { code?: unknown; cause?: unknown };
  if (candidato.code === '23505') return true;
  return conflitoDeCodigo(candidato.cause, profundidade + 1);
}

export async function zonaAtiva(
  tx: TenantDb, tenantId: string, zoneId: string,
) {
  const [zona] = await tx.select().from(zones).where(and(
    eq(zones.tenantId, tenantId), eq(zones.id, zoneId), eq(zones.active, true),
  )).limit(1);
  if (!zona) throw new AppError('NOT_FOUND', 'Zona de entrega não encontrada ou inativa.');
  return zona;
}

export async function opcaoAtiva(
  tx: TenantDb, tenantId: string, optionId: string,
) {
  const [opcao] = await tx.select().from(deliveryOptions).where(and(
    eq(deliveryOptions.tenantId, tenantId),
    eq(deliveryOptions.id, optionId),
    eq(deliveryOptions.active, true),
  )).limit(1);
  if (!opcao) throw new AppError('NOT_FOUND', 'Opção de entrega não encontrada ou inativa.');
  return opcao;
}

export async function criarZona(tenantId: string, input: {
  code: string; name: string; cepPrefix: string; active?: boolean;
}) {
  return withTenant(tenantId, async (tx) => {
    try {
      const [zona] = await tx.insert(zones).values({
        id: uuidv7(), tenantId, code: input.code, name: input.name,
        cepPrefix: input.cepPrefix, active: input.active ?? true,
      }).returning();
      return zona;
    } catch (erro) {
      if (conflitoDeCodigo(erro)) throw new AppError('CODE_CONFLICT');
      throw erro;
    }
  });
}

export async function listarZonas(tenantId: string) {
  return withTenant(tenantId, (tx) => tx.select().from(zones)
    .where(eq(zones.tenantId, tenantId)));
}

export async function criarOpcaoEntrega(tenantId: string, input: {
  code: string; description: string; amountCents: number; active?: boolean;
}) {
  return withTenant(tenantId, async (tx) => {
    try {
      const [opcao] = await tx.insert(deliveryOptions).values({
        id: uuidv7(), tenantId, code: input.code, description: input.description,
        amountCents: input.amountCents, active: input.active ?? true,
      }).returning();
      return opcao;
    } catch (erro) {
      if (conflitoDeCodigo(erro)) throw new AppError('CODE_CONFLICT');
      throw erro;
    }
  });
}

export async function listarOpcoesEntrega(tenantId: string) {
  return withTenant(tenantId, (tx) => tx.select().from(deliveryOptions)
    .where(eq(deliveryOptions.tenantId, tenantId)));
}
