import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { withTenant, type TenantDb } from '../db/client.js';
import { costCenters, departments, iavendaiEvents, organizations } from '../db/schema.js';
import { exigirPaiValido, semConflitoDeCodigo } from './hierarchy.js';

export interface EstruturaInput {
  code: string;
  name: string;
  parentId?: string;
}

function respostaOrganizacao(linha: typeof organizations.$inferSelect) {
  return {
    id: linha.id,
    code: linha.code,
    name: linha.name,
    tenantId: linha.tenantId,
    createdAt: linha.createdAt,
  };
}

function respostaEstrutura(linha: typeof costCenters.$inferSelect) {
  return {
    id: linha.id,
    code: linha.code,
    name: linha.name,
    parentId: linha.parentId,
    tenantId: linha.tenantId,
    createdAt: linha.createdAt,
  };
}

export async function listarOrganizacoes(tx: TenantDb, tenantId: string) {
  const linhas = await tx.select().from(organizations)
    .where(eq(organizations.tenantId, tenantId))
    .orderBy(desc(organizations.createdAt));
  return linhas.map(respostaOrganizacao);
}

export async function criarOrganizacao(tenantId: string, input: EstruturaInput) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    await exigirPaiValido(tx, tenantId, input.parentId, 'organizations');
    const [linha] = await tx.insert(organizations).values({
      id: uuidv7(),
      tenantId,
      code: input.code,
      name: input.name,
      parentId: input.parentId ?? null,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar organização.');
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'organization', entityId: linha.id, type: 'created',
      metadata: { code: linha.code },
    });
    return respostaOrganizacao(linha);
  }));
}

export async function listarCentrosCusto(tx: TenantDb, tenantId: string) {
  const linhas = await tx.select().from(costCenters)
    .where(eq(costCenters.tenantId, tenantId))
    .orderBy(desc(costCenters.createdAt));
  return linhas.map(respostaEstrutura);
}

export async function criarCentroCusto(tenantId: string, input: EstruturaInput) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    await exigirPaiValido(tx, tenantId, input.parentId, 'cost_centers');
    const [linha] = await tx.insert(costCenters).values({
      id: uuidv7(), tenantId,
      code: input.code, name: input.name, parentId: input.parentId ?? null,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar centro de custo.');
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'cost_center', entityId: linha.id, type: 'created',
      metadata: { code: linha.code },
    });
    return respostaEstrutura(linha);
  }));
}

export async function listarDepartamentos(tx: TenantDb, tenantId: string) {
  const linhas = await tx.select().from(departments)
    .where(eq(departments.tenantId, tenantId))
    .orderBy(desc(departments.createdAt));
  return linhas.map(respostaEstrutura);
}

export async function criarDepartamento(tenantId: string, input: EstruturaInput) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    await exigirPaiValido(tx, tenantId, input.parentId, 'departments');
    const [linha] = await tx.insert(departments).values({
      id: uuidv7(), tenantId,
      code: input.code, name: input.name, parentId: input.parentId ?? null,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar departamento.');
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'department', entityId: linha.id, type: 'created',
      metadata: { code: linha.code },
    });
    return respostaEstrutura(linha);
  }));
}

/** Conferência usada pelos testes: nenhum código se repete dentro do tenant. */
export async function codigoExiste(
  tx: TenantDb,
  tenantId: string,
  codigo: string,
): Promise<boolean> {
  const [linha] = await tx.select({ id: organizations.id })
    .from(organizations)
    .where(and(eq(organizations.tenantId, tenantId), eq(organizations.code, codigo)))
    .limit(1);
  return Boolean(linha);
}
