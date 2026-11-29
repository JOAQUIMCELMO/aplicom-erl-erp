import { and, desc, eq, gt, inArray, isNull, lte, or } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import { plateHistory, vehicles } from '../db/schema.js';
import { AppError } from '../errors.js';
import {
  analisarPlaca, converterPlacaLegada, formasEquivalentes,
  REGEX_PLACA_MERCOSUL, REGRA_CONVERSAO,
} from './plates.js';

export interface CriarVeiculoInput {
  customerName: string;
  customerEmail: string;
  make: string;
  model: string;
  modelYear?: number;
  plate: string;
}

function conflitoDePlaca(erro: unknown): boolean {
  return typeof erro === 'object' && erro !== null
    && (erro as { code?: unknown }).code === '23505';
}

async function executarSemReaproveitamento<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (erro) {
    if (conflitoDePlaca(erro)) {
      throw new AppError('PLATE_CONFLICT', undefined, {
        motivo: 'placa_ja_registrada_no_tenant',
      });
    }
    throw erro;
  }
}

/** Nenhuma forma equivalente pode existir no tenant, nem em vigência encerrada. */
async function exigirPlacaLivre(
  tx: TenantDb,
  tenantId: string,
  formas: string[],
  permitidas: Array<{ plate: string; vehicleId: string }> = [],
): Promise<void> {
  const encontradas = await tx.select({
    id: plateHistory.id,
    plate: plateHistory.plate,
    vehicleId: plateHistory.vehicleId,
  }).from(plateHistory).where(and(
    eq(plateHistory.tenantId, tenantId),
    inArray(plateHistory.plate, formas),
  ));

  const conflitos = encontradas.filter((linha) => !permitidas.some(
    (permitida) => permitida.plate === linha.plate
      && permitida.vehicleId === linha.vehicleId,
  ));
  if (conflitos.length > 0) {
    throw new AppError('PLATE_CONFLICT', undefined, {
      motivo: 'placa_ja_registrada_no_tenant',
      placas: conflitos.map((linha) => linha.plate),
    });
  }
}

export async function buscarVeiculo(
  tx: TenantDb,
  tenantId: string,
  id: string,
) {
  const [veiculo] = await tx.select().from(vehicles).where(and(
    eq(vehicles.tenantId, tenantId),
    eq(vehicles.id, id),
  )).limit(1);
  if (!veiculo) throw new AppError('NOT_FOUND', 'Veículo não encontrado.');
  return veiculo;
}

export async function listarVeiculos(
  tx: TenantDb,
  tenantId: string,
  placa?: string,
) {
  if (placa === undefined) {
    return tx.select().from(vehicles)
      .where(eq(vehicles.tenantId, tenantId))
      .orderBy(desc(vehicles.createdAt));
  }

  // Busca unificada: legado ou Mercosul, incluindo placas históricas.
  const formas = formasEquivalentes(placa);
  const historico = await tx.selectDistinct({ vehicleId: plateHistory.vehicleId })
    .from(plateHistory)
    .where(and(
      eq(plateHistory.tenantId, tenantId),
      inArray(plateHistory.plate, formas),
    ));
  if (historico.length === 0) return [];
  return tx.select().from(vehicles).where(and(
    eq(vehicles.tenantId, tenantId),
    inArray(vehicles.id, historico.map((linha) => linha.vehicleId)),
  )).orderBy(desc(vehicles.createdAt));
}

export async function listarPlacas(
  tx: TenantDb,
  tenantId: string,
  vehicleId: string,
) {
  return tx.select().from(plateHistory).where(and(
    eq(plateHistory.tenantId, tenantId),
    eq(plateHistory.vehicleId, vehicleId),
  )).orderBy(desc(plateHistory.validFrom));
}

/** Placa em vigor no momento atual (sem data de encerramento). */
export async function placaAtiva(
  tx: TenantDb,
  tenantId: string,
  vehicleId: string,
) {
  const [linha] = await tx.select().from(plateHistory).where(and(
    eq(plateHistory.tenantId, tenantId),
    eq(plateHistory.vehicleId, vehicleId),
    isNull(plateHistory.validTo),
  )).orderBy(desc(plateHistory.validFrom)).limit(1);
  return linha ?? null;
}

/** A OS resolve a placa vigente na data de entrada; sem vigência, falha segura. */
export async function resolverPlacaNaData(
  tx: TenantDb,
  tenantId: string,
  vehicleId: string,
  entryAt: Date,
) {
  const [linha] = await tx.select().from(plateHistory).where(and(
    eq(plateHistory.tenantId, tenantId),
    eq(plateHistory.vehicleId, vehicleId),
    lte(plateHistory.validFrom, entryAt),
    or(isNull(plateHistory.validTo), gt(plateHistory.validTo, entryAt)),
  )).orderBy(desc(plateHistory.validFrom), desc(plateHistory.createdAt)).limit(1);
  if (!linha) {
    throw new AppError(
      'PLATE_NOT_VALID',
      'Não há placa vigente para o veículo na data de entrada informada.',
    );
  }
  return linha;
}

export async function criarVeiculo(tenantId: string, input: CriarVeiculoInput) {
  const analisada = analisarPlaca(input.plate);
  const formas = formasEquivalentes(analisada.placa);

  return executarSemReaproveitamento(() => withTenant(tenantId, async (tx) => {
    await exigirPlacaLivre(tx, tenantId, formas);

    const [veiculo] = await tx.insert(vehicles).values({
      id: uuidv7(),
      tenantId,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      make: input.make,
      model: input.model,
      modelYear: input.modelYear,
    }).returning();

    const agora = new Date();
    const linhas: Array<typeof plateHistory.$inferInsert> = [];
    if (analisada.convertida) {
      // Mercosul A–J: origem cinza fica registrada como linha encerrada e a
      // convertida é a vigente, com regra e data da conversão.
      linhas.push({
        id: uuidv7(), tenantId, vehicleId: veiculo!.id,
        plate: analisada.origemLegada!,
        validFrom: new Date(0), validTo: agora,
      });
      linhas.push({
        id: uuidv7(), tenantId, vehicleId: veiculo!.id,
        plate: analisada.placa,
        originPlate: analisada.origemLegada,
        conversionRule: REGRA_CONVERSAO,
        convertedAt: agora,
        validFrom: agora, validTo: null,
      });
    } else {
      // Legada ou Mercosul nativa K–Z: origem nula.
      linhas.push({
        id: uuidv7(), tenantId, vehicleId: veiculo!.id,
        plate: analisada.placa,
        validFrom: new Date(0), validTo: null,
      });
    }
    await tx.insert(plateHistory).values(linhas);

    return { ...veiculo!, activePlate: analisada.placa };
  }));
}

export async function trocarPlaca(
  tenantId: string,
  vehicleId: string,
  input: { plate: string; validFrom?: Date },
) {
  const analisada = analisarPlaca(input.plate);
  const formas = formasEquivalentes(analisada.placa);
  const validFrom = input.validFrom ?? new Date();

  return executarSemReaproveitamento(() => withTenant(tenantId, async (tx) => {
    // Serializa alterações de vigência do mesmo veículo.
    const [bloqueado] = await tx.select({ id: vehicles.id })
      .from(vehicles).where(and(
        eq(vehicles.tenantId, tenantId),
        eq(vehicles.id, vehicleId),
      )).for('update').limit(1);
    if (!bloqueado) throw new AppError('NOT_FOUND', 'Veículo não encontrado.');

    // Se a origem derivada já pertence a este veículo, é a mesma placa física
    // sendo convertida — não é reaproveitamento.
    const permitidas = analisada.origemLegada
      ? [{ plate: analisada.origemLegada, vehicleId }]
      : [];
    await exigirPlacaLivre(tx, tenantId, formas, permitidas);

    const atual = await placaAtiva(tx, tenantId, vehicleId);
    if (atual && atual.validFrom > validFrom) {
      throw new AppError(
        'INVALID_STATE',
        'A data da troca não pode ser anterior ao início da vigência atual.',
      );
    }
    if (atual) {
      await tx.update(plateHistory)
        .set({ validTo: validFrom })
        .where(and(
          eq(plateHistory.tenantId, tenantId),
          eq(plateHistory.id, atual.id),
          isNull(plateHistory.validTo),
        ));
    }

    if (analisada.convertida) {
      const [origem] = await tx.select().from(plateHistory).where(and(
        eq(plateHistory.tenantId, tenantId),
        eq(plateHistory.vehicleId, vehicleId),
        eq(plateHistory.plate, analisada.origemLegada!),
      )).limit(1);
      if (origem) {
        if (origem.validTo === null) {
          await tx.update(plateHistory)
            .set({ validTo: validFrom })
            .where(and(
              eq(plateHistory.tenantId, tenantId),
              eq(plateHistory.id, origem.id),
              isNull(plateHistory.validTo),
            ));
        }
      } else {
        await tx.insert(plateHistory).values({
          id: uuidv7(), tenantId, vehicleId,
          plate: analisada.origemLegada!,
          validFrom, validTo: validFrom,
        });
      }
    }

    await tx.insert(plateHistory).values({
      id: uuidv7(), tenantId, vehicleId,
      plate: analisada.placa,
      originPlate: analisada.convertida ? analisada.origemLegada : null,
      conversionRule: analisada.convertida ? REGRA_CONVERSAO : null,
      convertedAt: analisada.convertida ? validFrom : null,
      validFrom, validTo: null,
    });

    return listarPlacas(tx, tenantId, vehicleId);
  }));
}

export async function converterPlaca(
  tenantId: string,
  vehicleId: string,
  actor: string,
) {
  return executarSemReaproveitamento(() => withTenant(tenantId, async (tx) => {
    const [bloqueado] = await tx.select({ id: vehicles.id })
      .from(vehicles).where(and(
        eq(vehicles.tenantId, tenantId),
        eq(vehicles.id, vehicleId),
      )).for('update').limit(1);
    if (!bloqueado) throw new AppError('NOT_FOUND', 'Veículo não encontrado.');

    const atual = await placaAtiva(tx, tenantId, vehicleId);
    if (!atual) {
      throw new AppError('PLATE_NOT_VALID', 'O veículo não possui placa vigente.');
    }
    if (REGEX_PLACA_MERCOSUL.test(atual.plate)) {
      throw new AppError(
        'INVALID_STATE',
        'A placa vigente já está no formato Mercosul e não pode ser convertida novamente.',
      );
    }

    const convertida = converterPlacaLegada(atual.plate);
    await exigirPlacaLivre(tx, tenantId, [convertida]);

    const agora = new Date();
    await tx.update(plateHistory)
      .set({ validTo: agora })
      .where(and(
        eq(plateHistory.tenantId, tenantId),
        eq(plateHistory.id, atual.id),
        isNull(plateHistory.validTo),
      ));
    await tx.insert(plateHistory).values({
      id: uuidv7(), tenantId, vehicleId,
      plate: convertida,
      originPlate: atual.plate,
      conversionRule: REGRA_CONVERSAO,
      convertedAt: agora,
      actor,
      validFrom: agora, validTo: null,
    });

    return {
      vehicleId,
      origem: atual.plate,
      placa: convertida,
      conversionRule: REGRA_CONVERSAO,
      convertedAt: agora,
      historico: await listarPlacas(tx, tenantId, vehicleId),
    };
  }));
}
