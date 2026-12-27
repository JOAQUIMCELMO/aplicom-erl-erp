import { and, asc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { enviarEmail } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import {
  checkpoints, deliveries, entregasEvents, proofs, routes,
} from '../db/schema.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import {
  opcaoAtiva, conflitoDeCodigo, zonaAtiva,
} from './hierarchy.js';
import {
  notificacoesDaEntrega, registrarNotificacao, type NotificacaoResposta,
} from './notificacoes.js';

export interface EntregaResposta {
  id: string;
  deliveryNumber: string;
  idempotencyKey: string;
  reference: string | null;
  zoneId: string;
  deliveryOptionId: string;
  recipientName: string;
  address: string;
  cep: string;
  scheduledFrom: Date;
  scheduledTo: Date;
  status: string;
  routeId: string | null;
  position: number | null;
  createdAt: Date;
  checkpoints: Array<{
    status: string; note: string | null; actor: string | null; createdAt: Date;
  }>;
  proof: {
    recipientName: string; note: string | null; reference: string; createdAt: Date;
  } | null;
  notifications: NotificacaoResposta[];
}

async function entregaNoBanco(
  tx: TenantDb, tenantId: string, entregaId: string,
): Promise<EntregaResposta> {
  const [entrega] = await tx.select().from(deliveries).where(and(
    eq(deliveries.tenantId, tenantId), eq(deliveries.id, entregaId),
  )).limit(1);
  if (!entrega) throw new AppError('NOT_FOUND', 'Entrega não encontrada nesta empresa.');

  const eventos = await tx.select({
    status: checkpoints.status, note: checkpoints.note,
    actor: checkpoints.actor, createdAt: checkpoints.createdAt,
  }).from(checkpoints).where(and(
    eq(checkpoints.tenantId, tenantId), eq(checkpoints.deliveryId, entregaId),
  )).orderBy(asc(checkpoints.createdAt));

  const [comprovante] = await tx.select().from(proofs).where(and(
    eq(proofs.tenantId, tenantId), eq(proofs.deliveryId, entregaId),
  )).limit(1);

  const avisos = await notificacoesDaEntrega(tx, tenantId, entregaId);

  return {
    id: entrega.id, deliveryNumber: entrega.deliveryNumber,
    idempotencyKey: entrega.idempotencyKey, reference: entrega.reference,
    zoneId: entrega.zoneId, deliveryOptionId: entrega.deliveryOptionId,
    recipientName: entrega.recipientName, address: entrega.address, cep: entrega.cep,
    scheduledFrom: entrega.scheduledFrom, scheduledTo: entrega.scheduledTo,
    status: entrega.status, routeId: entrega.routeId, position: entrega.position,
    createdAt: entrega.createdAt,
    checkpoints: eventos,
    proof: comprovante ? {
      recipientName: comprovante.recipientName, note: comprovante.note,
      reference: comprovante.reference, createdAt: comprovante.createdAt,
    } : null,
    notifications: avisos,
  };
}

export async function buscarEntrega(tenantId: string, entregaId: string) {
  return withTenant(tenantId, (tx) => entregaNoBanco(tx, tenantId, entregaId));
}

export async function listarEntregas(tenantId: string) {
  return withTenant(tenantId, async (tx) => {
    const linhas = await tx.select({ id: deliveries.id }).from(deliveries)
      .where(eq(deliveries.tenantId, tenantId))
      .orderBy(asc(deliveries.createdAt));
    const resultado: EntregaResposta[] = [];
    for (const linha of linhas) {
      resultado.push(await entregaNoBanco(tx, tenantId, linha.id));
    }
    return resultado;
  });
}

export interface CriarEntregaInput {
  idempotencyKey: string;
  reference?: string;
  zoneId: string;
  deliveryOptionId: string;
  recipientName: string;
  address: string;
  cep: string;
  scheduledFrom: Date;
  scheduledTo: Date;
}

export interface ResultadoEntrega {
  entrega: EntregaResposta;
  replay: boolean;
}

export async function criarEntrega(
  tenantId: string, input: CriarEntregaInput,
): Promise<ResultadoEntrega> {
  const anterior = await withTenant(tenantId, async (tx) => {
    const [linha] = await tx.select({ id: deliveries.id }).from(deliveries).where(and(
      eq(deliveries.tenantId, tenantId),
      eq(deliveries.idempotencyKey, input.idempotencyKey),
    )).limit(1);
    return linha?.id ?? null;
  });
  if (anterior) return { entrega: await buscarEntrega(tenantId, anterior), replay: true };

  if (input.scheduledTo < input.scheduledFrom) {
    throw new AppError('INVALID_REQUEST', 'A janela de entrega informada é inválida.');
  }

  const entregaId = uuidv7();
  try {
    await withTenant(tenantId, async (tx) => {
      const zona = await zonaAtiva(tx, tenantId, input.zoneId);
      await opcaoAtiva(tx, tenantId, input.deliveryOptionId);
      const cepNumeros = input.cep.replace(/\D/g, '');
      if (!cepNumeros.startsWith(zona.cepPrefix.replace(/\D/g, ''))) {
        throw new AppError('INVALID_REQUEST', 'O CEP informado está fora da zona de entrega.');
      }

      const numero = `ENT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${entregaId.slice(-8).toUpperCase()}`;
      await tx.insert(deliveries).values({
        id: entregaId, tenantId, deliveryNumber: numero,
        idempotencyKey: input.idempotencyKey, reference: input.reference ?? null,
        zoneId: input.zoneId, deliveryOptionId: input.deliveryOptionId,
        recipientName: input.recipientName, address: input.address, cep: input.cep,
        scheduledFrom: input.scheduledFrom, scheduledTo: input.scheduledTo,
        status: 'pending',
      });
      await tx.insert(checkpoints).values({
        id: uuidv7(), tenantId, deliveryId: entregaId, status: 'pending',
        actor: 'sistema', note: 'Entrega registrada sem efeito externo.',
      });
      await tx.insert(entregasEvents).values({
        id: uuidv7(), tenantId, entityType: 'delivery', entityId: entregaId,
        type: 'created', metadata: { idempotencyKey: input.idempotencyKey },
      });
    });
  } catch (erro) {
    if (conflitoDeCodigo(erro)) {
      const existente = await withTenant(tenantId, async (tx) => {
        const [linha] = await tx.select({ id: deliveries.id }).from(deliveries).where(and(
          eq(deliveries.tenantId, tenantId),
          eq(deliveries.idempotencyKey, input.idempotencyKey),
        )).limit(1);
        return linha?.id ?? null;
      });
      if (existente) return { entrega: await buscarEntrega(tenantId, existente), replay: true };
    }
    throw erro;
  }
  return { entrega: await buscarEntrega(tenantId, entregaId), replay: false };
}

export async function atribuirEntrega(
  tenantId: string, entregaId: string, input: { routeId: string; position: number },
) {
  return withTenant(tenantId, async (tx) => {
    const [entrega] = await tx.select().from(deliveries).where(and(
      eq(deliveries.tenantId, tenantId), eq(deliveries.id, entregaId),
    )).for('update').limit(1);
    if (!entrega) throw new AppError('NOT_FOUND', 'Entrega não encontrada nesta empresa.');
    if (entrega.status !== 'pending') throw new AppError('INVALID_STATE');

    const [rota] = await tx.select().from(routes).where(and(
      eq(routes.tenantId, tenantId), eq(routes.id, input.routeId),
    )).for('update').limit(1);
    if (!rota) throw new AppError('NOT_FOUND', 'Rota não encontrada nesta empresa.');
    if (rota.status !== 'planned') throw new AppError('INVALID_STATE');

    try {
      await tx.update(deliveries).set({
        status: 'assigned', routeId: input.routeId, position: input.position,
      }).where(and(eq(deliveries.tenantId, tenantId), eq(deliveries.id, entregaId)));
      await tx.insert(checkpoints).values({
        id: uuidv7(), tenantId, deliveryId: entregaId, status: 'assigned',
        actor: 'sistema', note: `Posição ${input.position} na rota ${rota.code}.`,
      });
      await tx.insert(entregasEvents).values({
        id: uuidv7(), tenantId, entityType: 'delivery', entityId: entregaId,
        type: 'assigned', metadata: { routeId: input.routeId, position: input.position },
      });
    } catch (erro) {
      if (conflitoDeCodigo(erro)) {
        throw new AppError('CODE_CONFLICT', 'Esta posição já está ocupada na rota.');
      }
      throw erro;
    }
    return entregaNoBanco(tx, tenantId, entregaId);
  });
}

export async function cancelarEntrega(
  tenantId: string, entregaId: string, actor: string,
) {
  return withTenant(tenantId, async (tx) => {
    const [entrega] = await tx.select().from(deliveries).where(and(
      eq(deliveries.tenantId, tenantId), eq(deliveries.id, entregaId),
    )).for('update').limit(1);
    if (!entrega) throw new AppError('NOT_FOUND', 'Entrega não encontrada nesta empresa.');
    if (entrega.status === 'cancelled') return entregaNoBanco(tx, tenantId, entregaId);
    if (!['pending', 'assigned'].includes(entrega.status)) throw new AppError('INVALID_STATE');

    await tx.update(deliveries).set({
      status: 'cancelled', routeId: null, position: null,
    }).where(and(eq(deliveries.tenantId, tenantId), eq(deliveries.id, entregaId)));
    await tx.insert(checkpoints).values({
      id: uuidv7(), tenantId, deliveryId: entregaId, status: 'cancelled',
      actor, note: 'Entrega cancelada; atribuição liberada.',
    });
    await tx.insert(entregasEvents).values({
      id: uuidv7(), tenantId, entityType: 'delivery', entityId: entregaId,
      type: 'cancelled', actor,
    });
    return entregaNoBanco(tx, tenantId, entregaId);
  });
}

export async function concluirEntrega(
  tenantId: string,
  entregaId: string,
  input: { recipientName: string; note?: string; reference: string; actor: string },
  traceId: string,
): Promise<ResultadoEntrega> {
  const precheck = await withTenant(tenantId, async (tx) => {
    const [entrega] = await tx.select().from(deliveries).where(and(
      eq(deliveries.tenantId, tenantId), eq(deliveries.id, entregaId),
    )).limit(1);
    if (!entrega) throw new AppError('NOT_FOUND', 'Entrega não encontrada nesta empresa.');
    if (entrega.status === 'delivered') return { entrega, replay: true };
    if (entrega.status !== 'in_transit') throw new AppError('INVALID_STATE');
    return { entrega, replay: false };
  });
  if (precheck.replay) {
    return { entrega: await buscarEntrega(tenantId, entregaId), replay: true };
  }

  const idempotencyKey = `entregas-conclusao-${entregaId}`;
  const envio = await publicarEmailComOutbox({
    tenantId,
    aggregateType: 'deliveries',
    aggregateId: entregaId,
    recipient: 'destinatario@aplicom.local',
    subject: `Conclusão da entrega ${precheck.entrega.deliveryNumber}`,
    message: 'A entrega foi concluída com comprovante local. Nenhuma consulta de rastreio externo foi feita.',
    idempotencyKey,
    traceId,
  }, enviarEmail);

  try {
    await withTenant(tenantId, async (tx) => {
      const [bloqueada] = await tx.select().from(deliveries).where(and(
        eq(deliveries.tenantId, tenantId), eq(deliveries.id, entregaId),
      )).for('update').limit(1);
      if (!bloqueada) throw new AppError('NOT_FOUND', 'Entrega não encontrada nesta empresa.');
      if (bloqueada.status === 'delivered') return;
      if (bloqueada.status !== 'in_transit') throw new AppError('INVALID_STATE');

      await tx.insert(proofs).values({
        id: uuidv7(), tenantId, deliveryId: entregaId,
        recipientName: input.recipientName, note: input.note,
        reference: input.reference,
      });
      await tx.update(deliveries).set({ status: 'delivered' }).where(and(
        eq(deliveries.tenantId, tenantId), eq(deliveries.id, entregaId),
      ));
      await tx.insert(checkpoints).values({
        id: uuidv7(), tenantId, deliveryId: entregaId, status: 'delivered',
        actor: input.actor, note: 'Comprovante local registrado.',
      });
      await registrarNotificacao(tx, {
        tenantId, deliveryId: entregaId,
        recipient: 'destinatario@aplicom.local',
        idempotencyKey,
        envio: { ...envio, connector_version: envio.connector_version ?? null },
      });
      await tx.insert(entregasEvents).values({
        id: uuidv7(), tenantId, entityType: 'delivery', entityId: entregaId,
        type: 'completed', actor: input.actor,
        metadata: { executionId: envio.execution_id, traceId: envio.trace_id },
      });
    });
  } catch (erro) {
    if (conflitoDeCodigo(erro)) {
      return { entrega: await buscarEntrega(tenantId, entregaId), replay: true };
    }
    throw erro;
  }
  return { entrega: await buscarEntrega(tenantId, entregaId), replay: false };
}

export async function falharEntrega(
  tenantId: string, entregaId: string, actor: string, reason: string,
) {
  return withTenant(tenantId, async (tx) => {
    const [entrega] = await tx.select().from(deliveries).where(and(
      eq(deliveries.tenantId, tenantId), eq(deliveries.id, entregaId),
    )).for('update').limit(1);
    if (!entrega) throw new AppError('NOT_FOUND', 'Entrega não encontrada nesta empresa.');
    if (!['assigned', 'in_transit'].includes(entrega.status)) throw new AppError('INVALID_STATE');

    await tx.update(deliveries).set({ status: 'failed' }).where(and(
      eq(deliveries.tenantId, tenantId), eq(deliveries.id, entregaId),
    ));
    await tx.insert(checkpoints).values({
      id: uuidv7(), tenantId, deliveryId: entregaId, status: 'failed',
      actor, note: reason,
    });
    await tx.insert(entregasEvents).values({
      id: uuidv7(), tenantId, entityType: 'delivery', entityId: entregaId,
      type: 'failed', actor, metadata: { reason },
    });
    return entregaNoBanco(tx, tenantId, entregaId);
  });
}
