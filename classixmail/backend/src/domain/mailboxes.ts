import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { mailboxes } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovaCaixa {
  name: string;
  address: string;
}

function normalizarEndereco(address: string): string {
  return address.trim().toLowerCase();
}

export async function criarCaixa(
  tx: TenantDb,
  tenantId: string,
  input: NovaCaixa,
) {
  const address = normalizarEndereco(input.address);
  const [existente] = await tx
    .select({ id: mailboxes.id })
    .from(mailboxes)
    .where(and(eq(mailboxes.tenantId, tenantId), eq(mailboxes.address, address)))
    .limit(1);
  if (existente) {
    throw new AppError('INVALID_REQUEST', 'Endereço já cadastrado neste tenant.');
  }

  const [caixa] = await tx.insert(mailboxes).values({
    id: uuidv7(),
    tenantId,
    name: input.name.trim(),
    address,
  }).returning();
  return caixa;
}

export async function listarCaixas(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(mailboxes)
    .where(eq(mailboxes.tenantId, tenantId))
    .orderBy(desc(mailboxes.createdAt));
}

export async function buscarCaixa(
  tx: TenantDb,
  tenantId: string,
  caixaId: string,
) {
  const [caixa] = await tx
    .select()
    .from(mailboxes)
    .where(and(eq(mailboxes.tenantId, tenantId), eq(mailboxes.id, caixaId)))
    .limit(1);
  if (!caixa) throw new AppError('NOT_FOUND', 'Caixa não encontrada.');
  return caixa;
}
