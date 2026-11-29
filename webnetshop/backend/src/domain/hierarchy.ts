import { and, eq } from 'drizzle-orm';
import type { TenantDb } from '../db/client.js';
import { categories } from '../db/schema.js';
import { AppError } from '../errors.js';

/** Pai deve existir no mesmo tenant e a cadeia não pode formar ciclo. */
export async function exigirPaiValido(
  tx: TenantDb,
  tenantId: string,
  parentId: string | null | undefined,
  novoId?: string,
): Promise<void> {
  if (!parentId) return;
  const visitados = new Set<string>();
  let atual: string | null = parentId;
  while (atual) {
    if (novoId && atual === novoId) {
      throw new AppError('INVALID_STATE', 'A categoria não pode ser pai de si mesma.');
    }
    if (visitados.has(atual)) {
      throw new AppError('INVALID_STATE', 'A hierarquia cadastrada contém um ciclo.');
    }
    visitados.add(atual);
    const [linha] = await tx.select({ parentId: categories.parentId })
      .from(categories)
      .where(and(eq(categories.tenantId, tenantId), eq(categories.id, atual)))
      .limit(1);
    if (!linha) {
      throw new AppError('NOT_FOUND', 'A categoria pai não foi encontrada nesta empresa.');
    }
    atual = linha.parentId;
  }
}

/** O Drizzle 0.44 encapsula SQLSTATE em `cause`: trate recursivamente. */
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
