import { and, eq, gte, lt } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { z } from 'zod';
import type { TenantDb } from '../db/client.js';
import { projectQuotas, usage } from '../db/schema.js';
import { AppError } from '../errors.js';
import { assinaturaAtiva } from './assinaturas.js';

export const cotaSchema = z.object({
  subscriptionId: z.uuid(),
  projectId: z.uuid(),
  requestLimit: z.number().int().positive().max(1_000_000),
  tokenLimit: z.number().int().positive().max(1_000_000_000),
});

export type EntradaCota = z.infer<typeof cotaSchema>;

export const rateioSchema = z.object({
  subscriptionId: z.uuid(),
  projectIds: z.array(z.uuid()).min(1).max(200),
});

export interface CotaProjeto {
  id: string;
  projectId: string;
  requestLimit: number;
  tokenLimit: number;
}

export interface VerificacaoCota {
  permitido: boolean;
  projectId: string;
  capability: string;
  usadoRequests: number;
  usadoTokens: number;
  limiteRequests: number;
  limiteTokens: number;
  ciclo: { startsAt: string; renewsAt: string };
}

export async function listarCotas(
  tx: TenantDb,
  tenantId: string,
  subscriptionId: string,
): Promise<CotaProjeto[]> {
  const registros = await tx.select().from(projectQuotas).where(and(
    eq(projectQuotas.tenantId, tenantId),
    eq(projectQuotas.subscriptionId, subscriptionId),
  ));
  return registros.map((registro) => ({
    id: registro.id,
    projectId: registro.projectId,
    requestLimit: registro.requestLimit,
    tokenLimit: registro.tokenLimit,
  }));
}

export async function definirCota(
  tx: TenantDb,
  tenantId: string,
  entrada: EntradaCota,
  agora = new Date(),
): Promise<CotaProjeto> {
  const assinatura = await assinaturaAtiva(tx, tenantId, agora);
  if (!assinatura) {
    throw new AppError('NOT_ENTITLED', 'É necessária uma assinatura ativa para definir cotas.');
  }
  if (assinatura.id !== entrada.subscriptionId) {
    throw new AppError('NOT_FOUND', 'Assinatura não encontrada para a empresa.');
  }

  const cotas = await listarCotas(tx, tenantId, assinatura.id);
  const outras = cotas.filter((cota) => cota.projectId !== entrada.projectId);
  const totalRequests = outras.reduce((soma, cota) => soma + cota.requestLimit, 0);
  const totalTokens = outras.reduce((soma, cota) => soma + cota.tokenLimit, 0);

  if (
    totalRequests + entrada.requestLimit > assinatura.plano.requestLimit
    || totalTokens + entrada.tokenLimit > assinatura.plano.tokenLimit
  ) {
    throw new AppError('PLANO_INCOMPATIVEL', undefined, {
      plano: assinatura.plano.code,
      requestLimit: assinatura.plano.requestLimit,
      tokenLimit: assinatura.plano.tokenLimit,
    });
  }

  const existente = cotas.find((cota) => cota.projectId === entrada.projectId);
  if (existente) {
    await tx.update(projectQuotas).set({
      requestLimit: entrada.requestLimit,
      tokenLimit: entrada.tokenLimit,
      updatedAt: agora,
    }).where(and(
      eq(projectQuotas.id, existente.id), eq(projectQuotas.tenantId, tenantId),
    ));
    return {
      id: existente.id,
      projectId: entrada.projectId,
      requestLimit: entrada.requestLimit,
      tokenLimit: entrada.tokenLimit,
    };
  }

  const id = uuidv7();
  await tx.insert(projectQuotas).values({
    id,
    tenantId,
    subscriptionId: assinatura.id,
    projectId: entrada.projectId,
    requestLimit: entrada.requestLimit,
    tokenLimit: entrada.tokenLimit,
    createdAt: agora,
    updatedAt: agora,
  });
  return {
    id,
    projectId: entrada.projectId,
    requestLimit: entrada.requestLimit,
    tokenLimit: entrada.tokenLimit,
  };
}

function dividir(total: number, quantidade: number): number[] {
  const base = Math.floor(total / quantidade);
  const sobra = total % quantidade;
  return Array.from({ length: quantidade }, (_, indice) => base + (indice < sobra ? 1 : 0));
}

/** Rateio determinístico: divisão inteira com sobra para os primeiros projetos. */
export async function ratearCotas(
  tx: TenantDb,
  tenantId: string,
  entrada: z.infer<typeof rateioSchema>,
  agora = new Date(),
): Promise<CotaProjeto[]> {
  const assinatura = await assinaturaAtiva(tx, tenantId, agora);
  if (!assinatura) {
    throw new AppError('NOT_ENTITLED', 'É necessária uma assinatura ativa para ratear cotas.');
  }
  if (assinatura.id !== entrada.subscriptionId) {
    throw new AppError('NOT_FOUND', 'Assinatura não encontrada para a empresa.');
  }

  const projetos = [...new Set(entrada.projectIds)];
  const pedidos = dividir(assinatura.plano.requestLimit, projetos.length);
  const tokens = dividir(assinatura.plano.tokenLimit, projetos.length);

  await tx.delete(projectQuotas).where(and(
    eq(projectQuotas.tenantId, tenantId),
    eq(projectQuotas.subscriptionId, assinatura.id),
  ));

  const registros = await tx.insert(projectQuotas).values(projetos.map((projectId, indice) => ({
    id: uuidv7(),
    tenantId,
    subscriptionId: assinatura.id,
    projectId,
    requestLimit: pedidos[indice]!,
    tokenLimit: tokens[indice]!,
    createdAt: agora,
    updatedAt: agora,
  }))).returning();

  return registros.map((registro) => ({
    id: registro.id,
    projectId: registro.projectId,
    requestLimit: registro.requestLimit,
    tokenLimit: registro.tokenLimit,
  }));
}

/** CA-AID-004: nega antes de qualquer chamada ao Core. */
export async function verificarCota(
  tx: TenantDb,
  tenantId: string,
  projectId: string,
  capability: string,
  agora = new Date(),
): Promise<VerificacaoCota> {
  const assinatura = await assinaturaAtiva(tx, tenantId, agora);
  if (!assinatura) {
    throw new AppError('NOT_ENTITLED', 'Não há assinatura ativa que autorize o uso.');
  }

  const [cota] = await tx.select().from(projectQuotas).where(and(
    eq(projectQuotas.tenantId, tenantId),
    eq(projectQuotas.subscriptionId, assinatura.id),
    eq(projectQuotas.projectId, projectId),
  )).limit(1);

  if (!cota) {
    throw new AppError('QUOTA_EXCEEDED', 'O projeto não possui cota alocada no plano atual.', {
      projectId,
    });
  }

  const registros = await tx.select({
    tokens: usage.tokens,
  }).from(usage).where(and(
    eq(usage.tenantId, tenantId),
    eq(usage.projectId, projectId),
    gte(usage.createdAt, new Date(assinatura.startsAt)),
    lt(usage.createdAt, new Date(assinatura.renewsAt)),
  ));

  const usadoRequests = registros.length;
  const usadoTokens = registros.reduce((soma, registro) => soma + registro.tokens, 0);
  const permitido = usadoRequests < cota.requestLimit && usadoTokens < cota.tokenLimit;

  if (!permitido) {
    throw new AppError('QUOTA_EXCEEDED', undefined, {
      projectId,
      capability,
      usadoRequests,
      usadoTokens,
      limiteRequests: cota.requestLimit,
      limiteTokens: cota.tokenLimit,
    });
  }

  return {
    permitido,
    projectId,
    capability,
    usadoRequests,
    usadoTokens,
    limiteRequests: cota.requestLimit,
    limiteTokens: cota.tokenLimit,
    ciclo: { startsAt: assinatura.startsAt, renewsAt: assinatura.renewsAt },
  };
}
