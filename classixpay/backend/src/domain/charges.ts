import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { charges } from '../db/schema.js';
import { AppError } from '../errors.js';
import { paraTimestamptz } from './datas.js';

export interface NovaCobranca {
  orderReference: string;
  amountCents: number;
  currency: string;
  dueDate: string;
  customerEmail: string;
}

export function chaveCobranca(orderReference: string): string {
  return `classixpay-${orderReference}-charge`;
}

export async function criarCobranca(
  tx: TenantDb,
  tenantId: string,
  input: NovaCobranca,
) {
  const orderReference = input.orderReference.trim();
  const idempotencyKey = chaveCobranca(orderReference);
  const condicao = and(
    eq(charges.tenantId, tenantId),
    eq(charges.idempotencyKey, idempotencyKey),
  );

  const [existente] = await tx.select().from(charges).where(condicao).limit(1);
  if (existente) return existente;

  // A cobrança nasce SEMPRE pendente: nenhuma capacidade de pagamento é
  // executada, nenhum gateway é consultado e nenhum status de pago existe aqui.
  const [criada] = await tx.insert(charges).values({
    id: uuidv7(),
    tenantId,
    orderReference,
    idempotencyKey,
    amountCents: input.amountCents,
    currency: input.currency,
    dueDate: paraTimestamptz(input.dueDate),
    customerEmail: input.customerEmail,
    status: 'pending_homologacao',
  }).onConflictDoNothing().returning();
  if (criada) return criada;

  const [concorrente] = await tx.select().from(charges).where(condicao).limit(1);
  if (!concorrente) {
    throw new AppError('INTERNAL_ERROR', 'Não foi possível registrar a cobrança.');
  }
  return concorrente;
}

export async function listarCobrancas(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(charges)
    .where(eq(charges.tenantId, tenantId))
    .orderBy(desc(charges.createdAt));
}

export async function buscarCobranca(
  tx: TenantDb,
  tenantId: string,
  chargeId: string,
) {
  const [cobranca] = await tx
    .select()
    .from(charges)
    .where(and(eq(charges.tenantId, tenantId), eq(charges.id, chargeId)))
    .limit(1);
  if (!cobranca) throw new AppError('NOT_FOUND', 'Cobrança não encontrada.');
  return cobranca;
}
