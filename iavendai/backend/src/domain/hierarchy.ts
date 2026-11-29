import { and, eq } from 'drizzle-orm';
import type { TenantDb } from '../db/client.js';
import { accounts, costCenters, departments, organizations } from '../db/schema.js';
import { AppError } from '../errors.js';

export type TabelaHierarquia = 'organizations' | 'cost_centers' | 'departments' | 'accounts';

interface Pai { encontrado: boolean; parentId: string | null }

async function buscarPai(
  tx: TenantDb,
  tenantId: string,
  tabela: TabelaHierarquia,
  id: string,
): Promise<Pai> {
  switch (tabela) {
    case 'organizations': {
      const [linha] = await tx.select({ parentId: organizations.parentId })
        .from(organizations).where(and(
          eq(organizations.tenantId, tenantId), eq(organizations.id, id),
        )).limit(1);
      return { encontrado: Boolean(linha), parentId: linha?.parentId ?? null };
    }
    case 'cost_centers': {
      const [linha] = await tx.select({ parentId: costCenters.parentId })
        .from(costCenters).where(and(
          eq(costCenters.tenantId, tenantId), eq(costCenters.id, id),
        )).limit(1);
      return { encontrado: Boolean(linha), parentId: linha?.parentId ?? null };
    }
    case 'departments': {
      const [linha] = await tx.select({ parentId: departments.parentId })
        .from(departments).where(and(
          eq(departments.tenantId, tenantId), eq(departments.id, id),
        )).limit(1);
      return { encontrado: Boolean(linha), parentId: linha?.parentId ?? null };
    }
    case 'accounts': {
      const [linha] = await tx.select({ parentId: accounts.parentId })
        .from(accounts).where(and(
          eq(accounts.tenantId, tenantId), eq(accounts.id, id),
        )).limit(1);
      return { encontrado: Boolean(linha), parentId: linha?.parentId ?? null };
    }
  }
}

/** Pai deve existir no mesmo tenant e a cadeia não pode formar ciclo. */
export async function exigirPaiValido(
  tx: TenantDb,
  tenantId: string,
  parentId: string | null | undefined,
  tabela: TabelaHierarquia,
  novoId?: string,
): Promise<void> {
  if (!parentId) return;
  const visitados = new Set<string>();
  let atual: string | null = parentId;
  while (atual) {
    if (novoId && atual === novoId) {
      throw new AppError('INVALID_STATE', 'A hierarquia não pode formar um ciclo.');
    }
    if (visitados.has(atual)) {
      throw new AppError('INVALID_STATE', 'A hierarquia cadastrada contém um ciclo.');
    }
    visitados.add(atual);
    const pai = await buscarPai(tx, tenantId, tabela, atual);
    if (!pai.encontrado) {
      throw new AppError('NOT_FOUND', 'O registro pai não foi encontrado nesta empresa.');
    }
    atual = pai.parentId;
  }
}

/**
 * Violação da unique index de código vira erro de domínio, nunca erro cru.
 * O Drizzle 0.44 encapsula o erro do pg em `DrizzleQueryError`, então o código
 * SQLSTATE pode estar no próprio erro ou em `cause` (encadeado).
 */
export function conflitoDeCodigo(erro: unknown, profundidade = 0): boolean {
  if (profundidade > 5 || typeof erro !== 'object' || erro === null) return false;
  const candidato = erro as { code?: unknown; cause?: unknown };
  if (candidato.code === '23505') return true;
  return conflitoDeCodigo(candidato.cause, profundidade + 1);
}

export async function semConflitoDeCodigo<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (erro) {
    if (conflitoDeCodigo(erro)) throw new AppError('CODE_CONFLICT');
    throw erro;
  }
}
