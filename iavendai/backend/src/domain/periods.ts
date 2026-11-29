import { and, asc, desc, eq, isNotNull, isNull, gte } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { enviarEmail } from '../core/client.js';
import { withTenant, type TenantDb } from '../db/client.js';
import { iavendaiEvents, notifications, periods } from '../db/schema.js';
import { AppError } from '../errors.js';
import { publicarEmailComOutbox } from '../outbox/email.js';
import { semConflitoDeCodigo } from './hierarchy.js';

export interface PeriodoInput {
  code: string;
  startsAt: Date;
  endsAt: Date;
}

function respostaPeriodo(linha: typeof periods.$inferSelect) {
  return {
    id: linha.id,
    code: linha.code,
    startsAt: linha.startsAt,
    endsAt: linha.endsAt,
    closedAt: linha.closedAt,
    createdAt: linha.createdAt,
  };
}

export async function listarPeriodos(tx: TenantDb, tenantId: string) {
  return (await tx.select().from(periods)
    .where(eq(periods.tenantId, tenantId))
    .orderBy(desc(periods.createdAt))).map(respostaPeriodo);
}

export async function criarPeriodo(tenantId: string, input: PeriodoInput) {
  return semConflitoDeCodigo(() => withTenant(tenantId, async (tx) => {
    if (input.endsAt <= input.startsAt) {
      throw new AppError('INVALID_REQUEST', 'O fim do período deve ser posterior ao início.');
    }
    const [linha] = await tx.insert(periods).values({
      id: uuidv7(), tenantId,
      code: input.code, startsAt: input.startsAt, endsAt: input.endsAt,
    }).returning();
    if (!linha) throw new Error('Falha ao registrar período.');
    await tx.insert(iavendaiEvents).values({
      id: uuidv7(), tenantId,
      entityType: 'period', entityId: linha.id, type: 'created',
      metadata: { code: linha.code },
    });
    return respostaPeriodo(linha);
  }));
}

export async function buscarPeriodo(tx: TenantDb, tenantId: string, id: string) {
  const [linha] = await tx.select().from(periods).where(and(
    eq(periods.tenantId, tenantId), eq(periods.id, id),
  )).limit(1);
  if (!linha) throw new AppError('NOT_FOUND', 'Período não encontrado.');
  return linha;
}

/** Qualquer período fechado cujo fim alcance a data bloqueia o lançamento. */
export async function exigirPeriodoAberto(
  tx: TenantDb,
  tenantId: string,
  entryDate: Date,
  periodId?: string | null,
): Promise<void> {
  if (periodId) {
    const periodo = await buscarPeriodo(tx, tenantId, periodId);
    if (periodo.closedAt !== null) throw new AppError('PERIOD_CLOSED');
  }
  const [fechado] = await tx.select({ id: periods.id }).from(periods).where(and(
    eq(periods.tenantId, tenantId),
    periodoFechado(),
    gte(periods.endsAt, entryDate),
  )).limit(1);
  if (fechado) throw new AppError('PERIOD_CLOSED');
}

function periodoFechado() {
  return isNotNull(periods.closedAt);
}

async function notificacoesDoPeriodo(tx: TenantDb, tenantId: string, periodId: string) {
  const linhas = await tx.select().from(notifications).where(and(
    eq(notifications.tenantId, tenantId), eq(notifications.periodId, periodId),
  )).orderBy(asc(notifications.createdAt));
  return linhas.map((linha) => ({
    executionId: linha.executionId,
    traceId: linha.traceId,
    connectorVersion: linha.connectorVersion,
    idempotencyKey: linha.idempotencyKey,
  }));
}

function chaveIdempotencia(periodId: string): string {
  return `iavendai-periodo-${periodId}-close`;
}

/**
 * Fecha o período com `email.send` (única integração real, via Core) antes da
 * transição. O evento entra no outbox local primeiro; se o Core falhar, a
 * notificação e o fechamento não são gravados e o período permanece aberto.
 */
export async function fecharPeriodo(tenantId: string, periodId: string, traceId: string) {
  const chave = chaveIdempotencia(periodId);
  const preparacao = await withTenant(tenantId, async (tx) => {
    const periodo = await buscarPeriodo(tx, tenantId, periodId);
    const [registro] = await tx.select().from(notifications).where(and(
      eq(notifications.tenantId, tenantId),
      eq(notifications.idempotencyKey, chave),
    )).limit(1);
    if (periodo.closedAt !== null) {
      return { periodo, registro: registro ?? null, jaFechado: true };
    }
    return { periodo, registro: registro ?? null, jaFechado: false };
  });

  if (preparacao.jaFechado) {
    return withTenant(tenantId, async (tx) => ({
      ...respostaPeriodo(await buscarPeriodo(tx, tenantId, periodId)),
      notifications: await notificacoesDoPeriodo(tx, tenantId, periodId),
    }));
  }

  // Nenhuma capacidade a homologar é acionada, nenhuma consulta a fornecedor.
  const envio = preparacao.registro
    ? {
      execution_id: preparacao.registro.executionId,
      trace_id: preparacao.registro.traceId,
      connector_version: preparacao.registro.connectorVersion,
    }
    : await publicarEmailComOutbox({
      tenantId,
      aggregateType: 'periods',
      aggregateId: periodId,
      recipient: 'financeiro@aplicom.local',
      subject: `Fechamento do período ${preparacao.periodo.code}`,
      message: `O período ${preparacao.periodo.code} foi fechado no APLICOM IAVENDAI.`,
      idempotencyKey: chave,
      traceId,
    }, enviarEmail);

  return withTenant(tenantId, async (tx) => {
    const atual = await buscarPeriodo(tx, tenantId, periodId);
    if (atual.closedAt === null) {
      const agora = new Date();
      const [fechado] = await tx.update(periods).set({ closedAt: agora }).where(and(
        eq(periods.tenantId, tenantId),
        eq(periods.id, periodId),
        isNull(periods.closedAt),
      )).returning();
      if (!fechado) {
        throw new AppError('INVALID_STATE', 'O período não está mais aberto.');
      }
      await tx.insert(notifications).values({
        id: uuidv7(), tenantId, periodId,
        recipient: 'financeiro@aplicom.local',
        executionId: envio.execution_id,
        traceId: envio.trace_id,
        connectorVersion: envio.connector_version,
        idempotencyKey: chave,
      }).onConflictDoNothing();
      await tx.insert(iavendaiEvents).values({
        id: uuidv7(), tenantId,
        entityType: 'period', entityId: periodId, type: 'closed',
        metadata: { executionId: envio.execution_id, traceId: envio.trace_id },
      });
    }
    return {
      ...respostaPeriodo(await buscarPeriodo(tx, tenantId, periodId)),
      notifications: await notificacoesDoPeriodo(tx, tenantId, periodId),
    };
  });
}
