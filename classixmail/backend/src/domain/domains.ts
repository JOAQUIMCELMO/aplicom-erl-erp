import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { domains } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovoDominio {
  domain: string;
}

export interface VerificacaoDominio {
  actor: string;
  evidence: string;
}

function normalizarDominio(domain: string): string {
  return domain.trim().toLowerCase().replace(/\.$/, '');
}

export async function criarDominio(
  tx: TenantDb,
  tenantId: string,
  input: NovoDominio,
) {
  const dominio = normalizarDominio(input.domain);
  const [existente] = await tx
    .select({ id: domains.id })
    .from(domains)
    .where(and(eq(domains.tenantId, tenantId), eq(domains.domain, dominio)))
    .limit(1);
  if (existente) {
    throw new AppError('INVALID_REQUEST', 'Domínio já cadastrado neste tenant.');
  }

  const [registro] = await tx.insert(domains).values({
    id: uuidv7(),
    tenantId,
    domain: dominio,
    status: 'pending',
  }).returning();
  return registro;
}

export async function listarDominios(tx: TenantDb, tenantId: string) {
  return tx
    .select()
    .from(domains)
    .where(eq(domains.tenantId, tenantId))
    .orderBy(desc(domains.createdAt));
}

export async function buscarDominio(
  tx: TenantDb,
  tenantId: string,
  dominioId: string,
) {
  const [dominio] = await tx
    .select()
    .from(domains)
    .where(and(eq(domains.tenantId, tenantId), eq(domains.id, dominioId)))
    .limit(1);
  if (!dominio) throw new AppError('NOT_FOUND', 'Domínio não encontrado.');
  return dominio;
}

/**
 * A verificação é uma aprovação INTERNA: não há consulta DNS nem chamada a
 * fornecedor. O ator, a evidência e a data são gravados no domínio.
 */
export async function verificarDominio(
  tx: TenantDb,
  tenantId: string,
  dominioId: string,
  input: VerificacaoDominio,
) {
  const dominio = await buscarDominio(tx, tenantId, dominioId);
  if (dominio.status === 'verified') return dominio;
  if (dominio.status !== 'pending') {
    throw new AppError('INVALID_REQUEST', 'Domínio não pode ser verificado.');
  }

  const [atualizado] = await tx.update(domains).set({
    status: 'verified',
    verifiedBy: input.actor.trim(),
    evidence: input.evidence.trim(),
    verifiedAt: new Date(),
    updatedAt: new Date(),
  }).where(and(eq(domains.tenantId, tenantId), eq(domains.id, dominioId)))
    .returning();
  return atualizado;
}
