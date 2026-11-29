import { and, eq, inArray, isNull, lte, or } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { adminDb } from '../../db/client.js';
import { outboxEvents } from '../../db/schema.js';
import { tenantDb } from '../../db/tenant-transaction.js';
import { isAppError } from '../../shared/errors.js';
import {
  criarPublicador,
  type OutboxPublishEvent,
  type OutboxPublisher,
} from './outbox.publisher.js';

const MAX_TENTATIVAS = 5;
const INTERVALO_MS = 2000;

let timer: NodeJS.Timeout | undefined;
let processando = false;

function backoffMs(tentativas: number): number {
  return Math.min(60_000, 1000 * 2 ** Math.max(0, tentativas - 1));
}

/**
 * Publica os eventos já persistidos. A linha do outbox é criada na MESMA
 * transação da execução (D4); aqui ela é lida e entregue depois do commit.
 * A escrita do resultado volta a usar a role de runtime com RLS por tenant.
 */
export async function publicarPendentes(
  publisher: OutboxPublisher,
  agora: Date = new Date(),
): Promise<void> {
  const pendentes = await adminDb
    .select({
      id: outboxEvents.id,
      tenantId: outboxEvents.tenantId,
      aggregateType: outboxEvents.aggregateType,
      aggregateId: outboxEvents.aggregateId,
      eventType: outboxEvents.eventType,
      payload: outboxEvents.payload,
      attempts: outboxEvents.attempts,
    })
    .from(outboxEvents)
    .where(
      and(
        inArray(outboxEvents.status, ['pending', 'failed']),
        or(
          isNull(outboxEvents.nextAttemptAt),
          lte(outboxEvents.nextAttemptAt, agora),
        ),
      ),
    )
    .limit(200);

  const porTenant = new Map<string, OutboxPublishEvent[]>();
  for (const evento of pendentes) {
    const lista = porTenant.get(evento.tenantId) ?? [];
    lista.push(evento);
    porTenant.set(evento.tenantId, lista);
  }

  for (const [tenantId, eventos] of porTenant) {
    // A entrega é um efeito externo (HTTP): acontece FORA da transação de
    // tenant. Somente o resultado da tentativa volta ao banco, em transação
    // curta e isolada — um timeout da rede nunca mantém a conexão presa.
    const resultados: Array<{
      evento: OutboxPublishEvent;
      tentativas: number;
      codigo?: string;
    }> = [];

    for (const evento of eventos) {
      const tentativas = evento.attempts + 1;
      try {
        await publisher.publicar(evento);
        resultados.push({ evento, tentativas });
      } catch (erro) {
        // Somente o código do erro é registrado: mensagem de fornecedor
        // nunca entra em log nem em resposta.
        console.error('[aplicom] falha ao publicar evento do outbox', {
          eventId: evento.id,
          tentativas,
          codigo: isAppError(erro) ? erro.code : 'INTERNAL_ERROR',
        });
        resultados.push({
          evento,
          tentativas,
          codigo: isAppError(erro) ? erro.code : 'INTERNAL_ERROR',
        });
      }
    }

    await tenantDb(tenantId, async (tx) => {
      for (const resultado of resultados) {
        const onde = and(
          eq(outboxEvents.id, resultado.evento.id),
          inArray(outboxEvents.status, ['pending', 'failed']),
        );
        const { tentativas } = resultado;
        if (!resultado.codigo) {
          await tx
            .update(outboxEvents)
            .set({
              status: 'published',
              attempts: tentativas,
              nextAttemptAt: null,
              publishedAt: agora,
            })
            .where(onde);
          continue;
        }

        const esgotado = tentativas >= MAX_TENTATIVAS;
        await tx
          .update(outboxEvents)
          .set({
            status: esgotado ? 'dead' : 'failed',
            attempts: tentativas,
            nextAttemptAt: esgotado
              ? null
              : new Date(agora.getTime() + backoffMs(tentativas)),
          })
          .where(onde);
      }
    });
  }
}

export function startOutboxWorker(publisher?: OutboxPublisher | null): void {
  if (timer) return;

  const ativo =
    publisher === undefined
      ? criarPublicador({
          url: env.outboxPublisherUrl,
          secret: env.outboxPublisherSecret,
        })
      : publisher;

  if (!ativo) {
    console.warn(
      '[aplicom] OUTBOX_PUBLISHER_URL não definida: eventos do outbox permanecem pending.',
    );
    return;
  }

  timer = setInterval(async () => {
    if (processando) return;
    processando = true;
    try {
      await publicarPendentes(ativo);
    } catch (erro) {
      console.error('[aplicom] falha no ciclo do outbox worker', {
        codigo: isAppError(erro) ? erro.code : 'INTERNAL_ERROR',
      });
    } finally {
      processando = false;
    }
  }, INTERVALO_MS);

  timer.unref();
}

export function stopOutboxWorker(): void {
  if (timer) clearInterval(timer);
  timer = undefined;
}
