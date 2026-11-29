import { and, asc, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { subscriptionEvents, subscriptions } from '../db/schema.js';
import { AppError } from '../errors.js';

export interface NovaAssinatura {
  name: string;
  amountCents: number;
  currency: string;
  cycle: 'weekly' | 'monthly' | 'yearly';
}

export interface EventoAssinaturaView {
  type: string;
  actor: string;
  createdAt: string;
}

async function selecionarEventos(
  tx: TenantDb,
  tenantId: string,
  subscriptionId: string,
): Promise<EventoAssinaturaView[]> {
  const eventos = await tx
    .select({
      type: subscriptionEvents.type,
      actor: subscriptionEvents.actor,
      createdAt: subscriptionEvents.createdAt,
      id: subscriptionEvents.id,
    })
    .from(subscriptionEvents)
    .where(and(
      eq(subscriptionEvents.tenantId, tenantId),
      eq(subscriptionEvents.subscriptionId, subscriptionId),
    ))
    .orderBy(asc(subscriptionEvents.createdAt), asc(subscriptionEvents.id));
  return eventos.map((evento) => ({
    type: evento.type,
    actor: evento.actor,
    createdAt: evento.createdAt.toISOString(),
  }));
}

/** A assinatura sempre carrega seus eventos em ordem cronológica. */
async function comEventos<T extends { id: string }>(
  tx: TenantDb,
  tenantId: string,
  assinatura: T,
) {
  const events = await selecionarEventos(tx, tenantId, assinatura.id);
  return { ...assinatura, events };
}

export async function criarAssinatura(
  tx: TenantDb,
  tenantId: string,
  input: NovaAssinatura,
) {
  const [assinatura] = await tx.insert(subscriptions).values({
    id: uuidv7(),
    tenantId,
    name: input.name.trim(),
    amountCents: input.amountCents,
    currency: input.currency,
    cycle: input.cycle,
    status: 'draft',
  }).returning();
  return comEventos(tx, tenantId, assinatura);
}

export async function listarAssinaturas(tx: TenantDb, tenantId: string) {
  const assinaturas = await tx
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId))
    .orderBy(desc(subscriptions.createdAt));

  const resultado: Array<typeof assinaturas[number] & { events: EventoAssinaturaView[] }> = [];
  for (const assinatura of assinaturas) {
    resultado.push(await comEventos(tx, tenantId, assinatura));
  }
  return resultado;
}

export async function buscarAssinatura(
  tx: TenantDb,
  tenantId: string,
  subscriptionId: string,
) {
  const [assinatura] = await tx
    .select()
    .from(subscriptions)
    .where(and(
      eq(subscriptions.tenantId, tenantId),
      eq(subscriptions.id, subscriptionId),
    ))
    .limit(1);
  if (!assinatura) throw new AppError('NOT_FOUND', 'Assinatura não encontrada.');
  return assinatura;
}

async function registrarEvento(
  tx: TenantDb,
  tenantId: string,
  subscriptionId: string,
  type: string,
  actor: string,
): Promise<void> {
  // Vários eventos podem nascer no mesmo milissegundo. Um relógio monotônico
  // por assinatura preserva a ordem cronológica real de registro.
  const [ultimo] = await tx
    .select({ createdAt: subscriptionEvents.createdAt })
    .from(subscriptionEvents)
    .where(and(
      eq(subscriptionEvents.tenantId, tenantId),
      eq(subscriptionEvents.subscriptionId, subscriptionId),
    ))
    .orderBy(desc(subscriptionEvents.createdAt))
    .limit(1);
  const agora = new Date();
  const anterior = ultimo?.createdAt.getTime() ?? 0;
  const createdAt = new Date(Math.max(agora.getTime(), anterior + 1));

  await tx.insert(subscriptionEvents).values({
    id: uuidv7(),
    tenantId,
    subscriptionId,
    type,
    actor: actor.trim(),
    createdAt,
  });
}

/** Pausa é uma transição interna; nenhuma cobrança recorrente é executada. */
export async function pausarAssinatura(
  tx: TenantDb,
  tenantId: string,
  subscriptionId: string,
  actor: string,
) {
  const assinatura = await buscarAssinatura(tx, tenantId, subscriptionId);
  if (assinatura.status === 'paused') return comEventos(tx, tenantId, assinatura);
  if (assinatura.status !== 'draft') {
    throw new AppError(
      'INVALID_REQUEST',
      `Transição inválida: a assinatura está em ${assinatura.status}.`,
    );
  }

  const [atualizada] = await tx.update(subscriptions).set({
    status: 'paused',
    updatedAt: new Date(),
  }).where(and(
    eq(subscriptions.tenantId, tenantId),
    eq(subscriptions.id, subscriptionId),
  )).returning();
  await registrarEvento(tx, tenantId, subscriptionId, 'paused', actor);
  return comEventos(tx, tenantId, atualizada);
}

export async function cancelarAssinatura(
  tx: TenantDb,
  tenantId: string,
  subscriptionId: string,
  actor: string,
) {
  const assinatura = await buscarAssinatura(tx, tenantId, subscriptionId);
  if (assinatura.status === 'cancelled') return comEventos(tx, tenantId, assinatura);
  if (!['draft', 'paused'].includes(assinatura.status)) {
    throw new AppError(
      'INVALID_REQUEST',
      `Transição inválida: a assinatura está em ${assinatura.status}.`,
    );
  }

  const [atualizada] = await tx.update(subscriptions).set({
    status: 'cancelled',
    updatedAt: new Date(),
  }).where(and(
    eq(subscriptions.tenantId, tenantId),
    eq(subscriptions.id, subscriptionId),
  )).returning();
  await registrarEvento(tx, tenantId, subscriptionId, 'cancelled', actor);
  return comEventos(tx, tenantId, atualizada);
}

/** Renovação apenas agenda o evento: status permanece inalterado. */
export async function renovarAssinatura(
  tx: TenantDb,
  tenantId: string,
  subscriptionId: string,
  actor: string,
) {
  const assinatura = await buscarAssinatura(tx, tenantId, subscriptionId);
  await registrarEvento(tx, tenantId, subscriptionId, 'renewal_scheduled', actor);
  return comEventos(tx, tenantId, assinatura);
}

export async function listarEventosAssinatura(
  tx: TenantDb,
  tenantId: string,
  subscriptionId: string,
) {
  await buscarAssinatura(tx, tenantId, subscriptionId);
  return selecionarEventos(tx, tenantId, subscriptionId);
}
