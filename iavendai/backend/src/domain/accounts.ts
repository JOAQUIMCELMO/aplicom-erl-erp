import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import {
  accountReclassifications, accounts, iavendaiEvents,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { exigirPaiValido, semConflitoDeCodigo } from './hierarchy.js';

export interface ContaInput {
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  parentId?: string;
  active?: boolean;
  validFrom?: Date;
}

export interface ReclassificacaoInput {
  newCode: string;
  validFrom?: Date;
  actor: string;
}

function respostaConta(linha: typeof accounts.$inferSelect) {
  return {
    id: linha.id,
    code: linha.code,
    name: linha.name,
    type: linha.type,
    parentId: linha.parentId,
    active: linha.active,
    tenantId: linha.tenantId,
    createdAt: linha.createdAt,
  };
}

/** A listagem expõe também a vigência de cada conta. */
function respostaContaCompleta(linha: typeof accounts.$inferSelect) {
  return {
    ...respostaConta(linha),
    validFrom: linha.validFrom,
    validTo: linha.validTo,
  };
}

export async function listarContas(tx: TenantDb, tenantId: string) {
  const linhas = await tx.select().from(accounts)
    .where(eq(accounts.tenantId, tenantId))
    .orderBy(desc(accounts.createdAt));
  return linhas.map(respostaContaCompleta);
}

export async function buscarConta(tx: TenantDb, tenantId: string, id: string) {
  const [linha] = await tx.select().from(accounts).where(and(
    eq(accounts.tenantId, tenantId), eq(accounts.id, id),
  )).limit(1);
  if (!linha) throw new AppError('NOT_FOUND', 'Conta não encontrada.');
  return linha;
}

export async function criarConta(tenantId: string, input: ContaInput) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    await exigirPaiValido(tx, tenantId, input.parentId, 'accounts');
    const [linha] = await tx.insert(accounts).values({
      id: uuidv7(), tenantId,
      code: input.code, name: input.name, type: input.type,
      parentId: input.parentId ?? null,
      active: input.active ?? true,
      validFrom: input.validFrom ?? new Date(),
    }).returning();
    if (!linha) throw new Error('Falha ao registrar conta.');
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'account', entityId: linha.id, type: 'created',
      metadata: { code: linha.code, type: linha.type },
    });
    return respostaConta(linha);
  }));
}

/**
 * Reclassificação append-only: o código antigo e o fim da sua vigência ficam
 * no histórico; a conta passa a usar o código novo a partir de `validFrom`.
 */
export async function reclassificarConta(
  tenantId: string,
  accountId: string,
  input: ReclassificacaoInput,
) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    const [bloqueada] = await tx.select().from(accounts).where(and(
      eq(accounts.tenantId, tenantId), eq(accounts.id, accountId),
    )).for('update').limit(1);
    if (!bloqueada) throw new AppError('NOT_FOUND', 'Conta não encontrada.');

    const validFrom = input.validFrom ?? new Date();
    if (validFrom < bloqueada.validFrom) {
      throw new AppError(
        'INVALID_STATE',
        'A reclassificação não pode começar antes do início da vigência atual.',
      );
    }
    if (bloqueada.validTo && validFrom > bloqueada.validTo) {
      throw new AppError(
        'INVALID_STATE',
        'A reclassificação começa após o fim da vigência da conta.',
      );
    }
    if (input.newCode === bloqueada.code) {
      throw new AppError('INVALID_STATE', 'O novo código é igual ao código atual.');
    }
    const validTo = bloqueada.validTo ?? validFrom;

    const [registro] = await tx.insert(accountReclassifications).values({
      id: uuidv7(), tenantId, accountId,
      oldCode: bloqueada.code, newCode: input.newCode,
      validFrom, validTo, actor: input.actor,
    }).returning();
    await tx.update(accounts).set({
      code: input.newCode, validFrom, updatedAt: new Date(),
    }).where(and(
      eq(accounts.tenantId, tenantId), eq(accounts.id, accountId),
    ));
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'account', entityId: accountId, type: 'reclassified',
      actor: input.actor,
      metadata: { oldCode: bloqueada.code, newCode: input.newCode },
    });
    return {
      id: registro!.id,
      accountId,
      oldCode: bloqueada.code,
      newCode: input.newCode,
      validFrom,
      validTo,
      actor: input.actor,
    };
  }));
}

/** Conta ativa e vigente na data do lançamento — falha fechada. */
export async function validarContaParaLancamento(
  tx: TenantDb,
  tenantId: string,
  accountId: string,
  entryDate: Date,
) {
  const conta = await buscarConta(tx, tenantId, accountId);
  if (
    !conta.active
    || conta.validFrom > entryDate
    || (conta.validTo !== null && conta.validTo <= entryDate)
  ) {
    throw new AppError('ACCOUNT_INACTIVE');
  }
  return conta;
}
