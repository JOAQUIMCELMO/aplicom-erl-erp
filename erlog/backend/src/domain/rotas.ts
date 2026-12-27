import { and, asc, eq, gt, lt, ne, or } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { enviarEmail } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import { checkpoints, deliveries, entregasEvents, routes } from '../db/schema.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import {
  entregadorAtivoNoTx, veiculoAtivoNoTx,
} from './fleet.js';
import { conflitoDeCodigo } from './hierarchy.js';
import { registrarNotificacao } from './notificacoes.js';

export interface RotaResposta {
  id: string;
  code: string;
  vehicleId: string;
  driverId: string;
  startsAt: Date;
  endsAt: Date;
  status: string;
  createdAt: Date;
  deliveries: Array<{
    id: string; deliveryNumber: string; status: string; position: number | null;
  }>;
}

async function rotaNoBanco(tx: TenantDb, tenantId: string, rotaId: string): Promise<RotaResposta> {
  const [rota] = await tx.select().from(routes).where(and(
    eq(routes.tenantId, tenantId), eq(routes.id, rotaId),
  )).limit(1);
  if (!rota) throw new AppError('NOT_FOUND', 'Rota não encontrada nesta empresa.');

  const paradas = await tx.select({
    id: deliveries.id, deliveryNumber: deliveries.deliveryNumber,
    status: deliveries.status, position: deliveries.position,
  }).from(deliveries).where(and(
    eq(deliveries.tenantId, tenantId), eq(deliveries.routeId, rotaId),
  )).orderBy(asc(deliveries.position));

  return {
    id: rota.id, code: rota.code, vehicleId: rota.vehicleId,
    driverId: rota.driverId, startsAt: rota.startsAt, endsAt: rota.endsAt,
    status: rota.status, createdAt: rota.createdAt, deliveries: paradas,
  };
}

export async function buscarRota(tenantId: string, rotaId: string) {
  return withTenant(tenantId, (tx) => rotaNoBanco(tx, tenantId, rotaId));
}

export async function listarRotas(tenantId: string) {
  return withTenant(tenantId, async (tx) => {
    const linhas = await tx.select({ id: routes.id }).from(routes)
      .where(eq(routes.tenantId, tenantId))
      .orderBy(asc(routes.createdAt));
    const resultado: RotaResposta[] = [];
    for (const linha of linhas) {
      resultado.push(await rotaNoBanco(tx, tenantId, linha.id));
    }
    return resultado;
  });
}

export interface CriarRotaInput {
  code: string;
  vehicleId: string;
  driverId: string;
  startsAt: Date;
  endsAt: Date;
}

export async function criarRota(tenantId: string, input: CriarRotaInput) {
  return withTenant(tenantId, async (tx) => {
    await veiculoAtivoNoTx(tx, tenantId, input.vehicleId);
    await entregadorAtivoNoTx(tx, tenantId, input.driverId);

    const conflito = await tx.select({ id: routes.id }).from(routes).where(and(
      eq(routes.tenantId, tenantId),
      ne(routes.status, 'cancelled'),
      or(
        eq(routes.vehicleId, input.vehicleId),
        eq(routes.driverId, input.driverId),
      ),
      lt(routes.startsAt, input.endsAt),
      gt(routes.endsAt, input.startsAt),
    )).limit(1);
    if (conflito.length > 0) throw new AppError('ROUTE_CONFLICT');

    const rotaId = uuidv7();
    try {
      await tx.insert(routes).values({
        id: rotaId, tenantId, code: input.code, vehicleId: input.vehicleId,
        driverId: input.driverId, startsAt: input.startsAt, endsAt: input.endsAt,
        status: 'planned',
      });
      await tx.insert(entregasEvents).values({
        id: uuidv7(), tenantId, entityType: 'route', entityId: rotaId,
        type: 'planned', metadata: {
          vehicleId: input.vehicleId, driverId: input.driverId,
          startsAt: input.startsAt.toISOString(), endsAt: input.endsAt.toISOString(),
        },
      });
    } catch (erro) {
      if (conflitoDeCodigo(erro)) throw new AppError('CODE_CONFLICT');
      throw erro;
    }
    return rotaNoBanco(tx, tenantId, rotaId);
  });
}

export interface ResultadoInicioRota {
  rota: RotaResposta;
  replay: boolean;
}

/**
 * A saída é o primeiro efeito externo: valida-se o estado ANTES de chamar o
 * Core. Repetir a operação devolve a rota original sem novo e-mail.
 */
export async function iniciarRota(
  tenantId: string, rotaId: string, traceId: string,
): Promise<ResultadoInicioRota> {
  const precheck = await withTenant(tenantId, async (tx) => {
    const [rota] = await tx.select().from(routes).where(and(
      eq(routes.tenantId, tenantId), eq(routes.id, rotaId),
    )).limit(1);
    if (!rota) throw new AppError('NOT_FOUND', 'Rota não encontrada nesta empresa.');
    if (rota.status === 'cancelled') throw new AppError('INVALID_STATE');
    if (rota.status !== 'planned') return { rota, replay: true, paradas: [] };

    const paradas = await tx.select().from(deliveries).where(and(
      eq(deliveries.tenantId, tenantId), eq(deliveries.routeId, rotaId),
      eq(deliveries.status, 'assigned'),
    )).orderBy(asc(deliveries.position));
    if (paradas.length === 0) {
      throw new AppError('INVALID_REQUEST', 'A rota não possui entregas atribuídas.');
    }
    return { rota, replay: false, paradas };
  });

  if (precheck.replay) {
    return { rota: await buscarRota(tenantId, rotaId), replay: true };
  }

  // Nenhum e-mail é disparado antes do commit: a saída da rota precisa estar
  // persistida para que o aviso não descreva uma operação que não aconteceu.
  const envios = (precheck.paradas ?? []).map((parada) => ({
    deliveryId: parada.id,
    deliveryNumber: parada.deliveryNumber,
    idempotencyKey: `entregas-saida-${parada.id}`,
  }));

  await withTenant(tenantId, async (tx) => {
    const [bloqueada] = await tx.select().from(routes).where(and(
      eq(routes.tenantId, tenantId), eq(routes.id, rotaId),
    )).for('update').limit(1);
    if (!bloqueada) throw new AppError('NOT_FOUND', 'Rota não encontrada nesta empresa.');
    if (bloqueada.status === 'cancelled') throw new AppError('INVALID_STATE');
    if (bloqueada.status !== 'planned') return;

    await tx.update(routes).set({ status: 'in_progress' }).where(and(
      eq(routes.tenantId, tenantId), eq(routes.id, rotaId),
    ));
    for (const item of envios) {
      await tx.update(deliveries).set({ status: 'in_transit' }).where(and(
        eq(deliveries.tenantId, tenantId), eq(deliveries.id, item.deliveryId),
        eq(deliveries.status, 'assigned'),
      ));
      await tx.insert(checkpoints).values({
        id: uuidv7(), tenantId, deliveryId: item.deliveryId, status: 'in_transit',
        actor: 'sistema', note: 'Saída registrada na rota.',
      });
    }
    await tx.insert(entregasEvents).values({
      id: uuidv7(), tenantId, entityType: 'route', entityId: rotaId,
      type: 'started', metadata: { paradas: envios.length },
    });
  });

  const registrados: Array<{
    deliveryId: string; idempotencyKey: string;
    envio: Awaited<ReturnType<typeof enviarEmail>>;
  }> = [];
  for (const item of envios) {
    const envio = await publicarEmailComOutbox({
      tenantId,
      aggregateType: 'deliveries',
      aggregateId: item.deliveryId,
      recipient: 'destinatario@aplicom.local',
      subject: `Saída da entrega ${item.deliveryNumber}`,
      message: 'A entrega saiu para a rota. Nenhuma cotação externa ou rastreio de fornecedor foi consultado.',
      idempotencyKey: item.idempotencyKey,
      traceId,
    }, enviarEmail);
    registrados.push({
      ...item,
      envio: { ...envio, connector_version: envio.connector_version ?? null },
    });
  }
  await withTenant(tenantId, async (tx) => {
    for (const item of registrados) {
      await registrarNotificacao(tx, {
        tenantId, deliveryId: item.deliveryId,
        recipient: 'destinatario@aplicom.local',
        idempotencyKey: item.idempotencyKey, envio: item.envio,
      });
    }
  });

  return { rota: await buscarRota(tenantId, rotaId), replay: false };
}

export async function cancelarRota(
  tenantId: string, rotaId: string, actor: string,
) {
  return withTenant(tenantId, async (tx) => {
    const [rota] = await tx.select().from(routes).where(and(
      eq(routes.tenantId, tenantId), eq(routes.id, rotaId),
    )).for('update').limit(1);
    if (!rota) throw new AppError('NOT_FOUND', 'Rota não encontrada nesta empresa.');
    if (rota.status === 'cancelled' || rota.status === 'completed') {
      throw new AppError('INVALID_STATE');
    }

    const liberadas = await tx.select({ id: deliveries.id }).from(deliveries).where(and(
      eq(deliveries.tenantId, tenantId), eq(deliveries.routeId, rotaId),
    ));
    for (const linha of liberadas) {
      await tx.update(deliveries).set({
        status: 'pending', routeId: null, position: null,
      }).where(and(
        eq(deliveries.tenantId, tenantId), eq(deliveries.id, linha.id),
      ));
      await tx.insert(checkpoints).values({
        id: uuidv7(), tenantId, deliveryId: linha.id, status: 'released',
        actor, note: 'Rota cancelada; entrega liberada para nova atribuição.',
      });
    }
    await tx.update(routes).set({ status: 'cancelled' }).where(and(
      eq(routes.tenantId, tenantId), eq(routes.id, rotaId),
    ));
    await tx.insert(entregasEvents).values({
      id: uuidv7(), tenantId, entityType: 'route', entityId: rotaId,
      type: 'cancelled', actor, metadata: { liberadas: liberadas.length },
    });
    return rotaNoBanco(tx, tenantId, rotaId);
  });
}
