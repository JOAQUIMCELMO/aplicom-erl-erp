import { and, asc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import {
  iavendaiEvents, inventoryBalances, inventoryItems, inventoryLocations, inventoryMovements,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { semConflitoDeCodigo } from './hierarchy.js';

export interface MovimentoInput {
  itemId: string;
  locationId: string;
  kind: 'entry' | 'exit' | 'transfer';
  quantity: number;
  destinationLocationId?: string;
  note?: string;
}

function respostaItem(linha: typeof inventoryItems.$inferSelect) {
  return {
    id: linha.id, sku: linha.sku,
    description: linha.description,
    unitCostCents: linha.unitCostCents,
    createdAt: linha.createdAt,
  };
}

function respostaLocal(linha: typeof inventoryLocations.$inferSelect) {
  return {
    id: linha.id, code: linha.code,
    description: linha.description,
    createdAt: linha.createdAt,
  };
}

function respostaMovimento(linha: typeof inventoryMovements.$inferSelect) {
  return {
    id: linha.id,
    itemId: linha.itemId,
    locationId: linha.locationId,
    kind: linha.kind,
    quantity: linha.quantity,
    balanceAfter: linha.balanceAfter,
    createdAt: linha.createdAt,
  };
}

export async function criarItem(tenantId: string, input: {
  sku: string; description: string; unitCostCents: number;
}) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    const [linha] = await tx.insert(inventoryItems).values({
      id: uuidv7(), tenantId,
      sku: input.sku, description: input.description,
      unitCostCents: input.unitCostCents,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar item de inventário.');
    return respostaItem(linha);
  }));
}

export async function criarLocal(tenantId: string, input: {
  code: string; description: string;
}) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    const [linha] = await tx.insert(inventoryLocations).values({
      id: uuidv7(), tenantId,
      code: input.code, description: input.description,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar local de inventário.');
    return respostaLocal(linha);
  }));
}

export async function listarSaldos(tx: TenantDb, tenantId: string) {
  const linhas = await tx.select().from(inventoryBalances)
    .where(eq(inventoryBalances.tenantId, tenantId))
    .orderBy(asc(inventoryBalances.itemId), asc(inventoryBalances.locationId));
  return linhas.map((linha) => ({
    itemId: linha.itemId,
    locationId: linha.locationId,
    quantityOnHand: linha.quantityOnHand,
  }));
}

async function garantirItem(tx: TenantDb, tenantId: string, itemId: string) {
  const [linha] = await tx.select({ id: inventoryItems.id })
    .from(inventoryItems).where(and(
      eq(inventoryItems.tenantId, tenantId), eq(inventoryItems.id, itemId),
    )).limit(1);
  if (!linha) throw new AppError('NOT_FOUND', 'Item de inventário não encontrado.');
}

async function garantirLocal(tx: TenantDb, tenantId: string, localId: string) {
  const [linha] = await tx.select({ id: inventoryLocations.id })
    .from(inventoryLocations).where(and(
      eq(inventoryLocations.tenantId, tenantId), eq(inventoryLocations.id, localId),
    )).limit(1);
  if (!linha) throw new AppError('NOT_FOUND', 'Local de inventário não encontrado.');
}

/** Saldo criado se ainda não existir e bloqueado com SELECT ... FOR UPDATE. */
async function saldoBloqueado(
  tx: TenantDb,
  tenantId: string,
  itemId: string,
  localId: string,
) {
  await tx.insert(inventoryBalances).values({
    id: uuidv7(), tenantId, itemId, locationId: localId, quantityOnHand: 0,
  }).onConflictDoNothing();
  const [linha] = await tx.select().from(inventoryBalances).where(and(
    eq(inventoryBalances.tenantId, tenantId),
    eq(inventoryBalances.itemId, itemId),
    eq(inventoryBalances.locationId, localId),
  )).for('update').limit(1);
  if (!linha) throw new Error('Falha ao bloquear saldo de inventário.');
  return linha;
}

async function atualizarSaldo(
  tx: TenantDb,
  tenantId: string,
  saldoId: string,
  anterior: number,
  novo: number,
) {
  const [atualizado] = await tx.update(inventoryBalances).set({
    quantityOnHand: novo, updatedAt: new Date(),
  }).where(and(
    eq(inventoryBalances.tenantId, tenantId),
    eq(inventoryBalances.id, saldoId),
    eq(inventoryBalances.quantityOnHand, anterior),
  )).returning({ id: inventoryBalances.id });
  if (!atualizado) throw new AppError('INVALID_STATE', 'O saldo foi alterado durante a operação.');
}

/** Movimento e saldo são gravados juntos, na mesma transação de tenant. */
export async function registrarMovimento(tenantId: string, input: MovimentoInput) {
  return withTenant(tenantId, async (tx) => {
    await garantirItem(tx, tenantId, input.itemId);
    await garantirLocal(tx, tenantId, input.locationId);
    if (input.kind === 'transfer') {
      if (!input.destinationLocationId) {
        throw new AppError('INVALID_REQUEST', 'A transferência exige um local de destino.');
      }
      if (input.destinationLocationId === input.locationId) {
        throw new AppError('INVALID_STATE', 'Origem e destino da transferência são iguais.');
      }
      await garantirLocal(tx, tenantId, input.destinationLocationId);
    }

    let balanceAfter: number;
    let destinationLocationId: string | null = null;

    if (input.kind === 'transfer') {
      const destinoId = input.destinationLocationId!;
      // Ordem estável de bloqueio evita deadlock entre transferências opostas.
      const ids = [input.locationId, destinoId].sort();
      const bloqueados: Array<typeof inventoryBalances.$inferSelect> = [];
      for (const id of ids) {
        bloqueados.push(await saldoBloqueado(tx, tenantId, input.itemId, id));
      }
      const origem = bloqueados.find((saldo) => saldo.locationId === input.locationId)!;
      const destino = bloqueados.find((saldo) => saldo.locationId === destinoId)!;
      if (origem.quantityOnHand < input.quantity) throw new AppError('INSUFFICIENT_STOCK');
      await atualizarSaldo(
        tx, tenantId, origem.id, origem.quantityOnHand, origem.quantityOnHand - input.quantity,
      );
      await atualizarSaldo(
        tx, tenantId, destino.id, destino.quantityOnHand, destino.quantityOnHand + input.quantity,
      );
      // `balanceAfter` sempre descreve o saldo de `locationId` (a origem);
      // o saldo final do destino fica disponível em GET /inventory-balances.
      balanceAfter = origem.quantityOnHand - input.quantity;
      destinationLocationId = destinoId;
    } else {
      const saldo = await saldoBloqueado(tx, tenantId, input.itemId, input.locationId);
      if (input.kind === 'entry') {
        balanceAfter = saldo.quantityOnHand + input.quantity;
      } else {
        if (saldo.quantityOnHand < input.quantity) throw new AppError('INSUFFICIENT_STOCK');
        balanceAfter = saldo.quantityOnHand - input.quantity;
      }
      await atualizarSaldo(tx, tenantId, saldo.id, saldo.quantityOnHand, balanceAfter);
    }

    const [movimento] = await tx.insert(inventoryMovements).values({
      id: uuidv7(), tenantId,
      itemId: input.itemId, locationId: input.locationId,
      destinationLocationId, kind: input.kind,
      quantity: input.quantity, balanceAfter, note: input.note ?? null,
    }).returning();
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'inventory_movement', entityId: movimento!.id,
      type: input.kind,
      metadata: { itemId: input.itemId, locationId: input.locationId, quantity: input.quantity },
    });
    return respostaMovimento(movimento!);
  });
}
