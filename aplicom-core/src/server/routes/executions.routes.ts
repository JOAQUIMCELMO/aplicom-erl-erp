import type { FastifyInstance } from 'fastify';
import {
  MESSAGES_PT_BR, RETRYABLE,
  type ErrorCode, type ErrorDetail, type ExecutionView,
} from '@aplicom/base';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { adminDb } from '../../db/client.js';
import { tenantDb } from '../../db/tenant-transaction.js';
import {
  capabilities, connectorVersions, executions, idempotencyRecords,
} from '../../db/schema.js';
import { AppError, isKnownErrorCode } from '../../shared/errors.js';

const paramsSchema = z.object({ execution_id: z.uuid() });

/** Código gravado na execução é a autoridade; valor desconhecido nunca é exposto. */
function erroDaExecucao(codigo: string | null): ErrorDetail | null {
  if (!codigo) return null;
  const code: ErrorCode = isKnownErrorCode(codigo) ? codigo : 'INTERNAL_ERROR';
  return {
    code,
    message: MESSAGES_PT_BR[code],
    retryable: RETRYABLE[code],
    details: null,
  };
}

export async function executionsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/executions/:execution_id', async (request, reply) => {
    const claims = request.auth;
    if (!claims) throw new AppError('UNAUTHORIZED');
    const { execution_id } = paramsSchema.parse(request.params);

    const { row, snapshot } = await tenantDb(claims.tenantId, async (tx) => {
      const [found] = await tx
        .select()
        .from(executions)
        .where(
          and(
            eq(executions.id, execution_id),
            eq(executions.tenantId, claims.tenantId),
          ),
        )
        .limit(1);
      if (!found) return { row: undefined, snapshot: undefined };

      // O snapshot de idempotência é a resposta já entregue ao chamador.
      const [idem] = await tx
        .select({ responseSnapshot: idempotencyRecords.responseSnapshot })
        .from(idempotencyRecords)
        .where(eq(idempotencyRecords.executionId, found.id))
        .limit(1);
      return { row: found, snapshot: idem?.responseSnapshot };
    });

    if (!row) throw new AppError('NOT_FOUND');

    const conteudo = (snapshot as { data?: unknown } | undefined)?.data;
    const data = conteudo && typeof conteudo === 'object'
      ? conteudo as Record<string, unknown>
      : null;

    // Nomes vêm do catálogo global, nunca de dado de outro tenant.
    const [cap] = await adminDb
      .select({ code: capabilities.code })
      .from(capabilities)
      .where(eq(capabilities.id, row.capabilityId))
      .limit(1);
    const [version] = row.connectorVersionId
      ? await adminDb
          .select({ version: connectorVersions.version })
          .from(connectorVersions)
          .where(eq(connectorVersions.id, row.connectorVersionId))
          .limit(1)
      : [undefined];

    const view: ExecutionView = {
      execution_id: row.id,
      capability: row.capabilityCode ?? cap?.code ?? 'capacidade_removida',
      status: row.status,
      created_at: row.createdAt.toISOString(),
      started_at: row.startedAt?.toISOString() ?? null,
      finished_at: row.finishedAt?.toISOString() ?? null,
      connector_version: version?.version ?? null,
      attempt: row.retryCount,
      data,
      input_redacted: (row.inputRedacted as Record<string, unknown> | null) ?? null,
      error: erroDaExecucao(row.errorCode),
      trace_id: row.traceId,
    };

    return reply.send(view);
  });
}
