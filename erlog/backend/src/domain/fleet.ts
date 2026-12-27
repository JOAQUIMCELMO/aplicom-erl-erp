import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import { drivers, vehicles } from '../db/schema.js';
import { AppError } from '../errors.js';
import { conflitoDeCodigo } from './hierarchy.js';

/**
 * Normalização local da placa: regra de domínio da logística, não consulta a
 * serviço externo. Legada LLLNNNN → Mercosul LLLNLNN com 0→A…9→J no 2º número.
 */
export function normalizarPlaca(valor: string): {
  plate: string; originalPlate: string; plateRule: string;
} {
  const original = valor.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z]{3}\d[A-Z]\d{2}$/.test(original)) {
    return { plate: original, originalPlate: original, plateRule: 'mercosul' };
  }
  const legada = /^([A-Z]{3})(\d)(\d)(\d{2})$/.exec(original);
  if (!legada) {
    throw new AppError('INVALID_REQUEST', 'Informe uma placa Mercosul (LLLNLNN) ou legada (LLLNNNN).');
  }
  const alfabeto = 'ABCDEFGHIJ';
  const convertida = alfabeto[Number(legada[3])]!;
  return {
    plate: `${legada[1]}${legada[2]}${convertida}${legada[4]}`,
    originalPlate: original,
    plateRule: `legada:${legada[3]}→${convertida}`,
  };
}

export async function criarVeiculo(tenantId: string, input: {
  code: string; plate: string; model?: string; capacityKg: number; active?: boolean;
}) {
  const placa = normalizarPlaca(input.plate);
  return withTenant(tenantId, async (tx) => {
    try {
      const [veiculo] = await tx.insert(vehicles).values({
        id: uuidv7(), tenantId, code: input.code, plate: placa.plate,
        originalPlate: placa.originalPlate, plateRule: placa.plateRule,
        model: input.model, capacityKg: input.capacityKg, active: input.active ?? true,
      }).returning();
      return veiculo;
    } catch (erro) {
      if (conflitoDeCodigo(erro)) throw new AppError('CODE_CONFLICT');
      throw erro;
    }
  });
}

export async function listarVeiculos(tenantId: string) {
  return withTenant(tenantId, (tx) => tx.select().from(vehicles)
    .where(eq(vehicles.tenantId, tenantId)));
}

export async function criarEntregador(tenantId: string, input: {
  code: string; name: string; active?: boolean;
}) {
  return withTenant(tenantId, async (tx) => {
    try {
      const [entregador] = await tx.insert(drivers).values({
        id: uuidv7(), tenantId, code: input.code, name: input.name,
        active: input.active ?? true,
      }).returning();
      return entregador;
    } catch (erro) {
      if (conflitoDeCodigo(erro)) throw new AppError('CODE_CONFLICT');
      throw erro;
    }
  });
}

export async function listarEntregadores(tenantId: string) {
  return withTenant(tenantId, (tx) => tx.select().from(drivers)
    .where(eq(drivers.tenantId, tenantId)));
}

export async function entregadorAtivoNoTx(
  tx: TenantDb, tenantId: string, driverId: string,
) {
  const [entregador] = await tx.select().from(drivers).where(and(
    eq(drivers.tenantId, tenantId), eq(drivers.id, driverId), eq(drivers.active, true),
  )).for('update').limit(1);
  if (!entregador) throw new AppError('NOT_FOUND', 'Entregador não encontrado ou inativo.');
  return entregador;
}

export async function veiculoAtivoNoTx(
  tx: TenantDb, tenantId: string, vehicleId: string,
) {
  const [veiculo] = await tx.select().from(vehicles).where(and(
    eq(vehicles.tenantId, tenantId), eq(vehicles.id, vehicleId), eq(vehicles.active, true),
  )).for('update').limit(1);
  if (!veiculo) throw new AppError('NOT_FOUND', 'Veículo não encontrado ou inativo.');
  return veiculo;
}
