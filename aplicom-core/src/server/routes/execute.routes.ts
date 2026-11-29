import type { FastifyInstance } from 'fastify';
import type { ExecuteResponse } from '@aplicom/base';
import {
  executeRequestSchema, isLegacyRequest,
} from '@aplicom/base';
import { eq } from 'drizzle-orm';
import { adminDb } from '../../db/client.js';
import { apps } from '../../db/schema.js';
import { executar } from '../../modules/execution/execute.service.js';
import { resolverOuFalhar } from '../../modules/registry/capability.service.js';
import { AppError } from '../../shared/errors.js';
import { validarTraceId } from '../../shared/trace.js';
import { assertClaimsMatch } from '../middleware/tenant-context.js';

export async function executeRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/v1/services/execute', async (request, reply) => {
    const startedAtMs = Date.now();
    const body = executeRequestSchema.parse(request.body);

    assertClaimsMatch(body, request);
    const claims = request.auth;
    if (!claims) throw new AppError('UNAUTHORIZED');

    const resolved = await resolverOuFalhar(
      isLegacyRequest(body)
        ? { serviceId: body.service_id, operationId: body.operation_id }
        : { capability: body.capability },
    );

    const headerKey = request.headers['idempotency-key'];
    const temHeader = typeof headerKey === 'string' && headerKey.length > 0;

    // Duas origens diferentes não podem competir pela mesma operação:
    // divergência é erro do chamador, nunca escolha silenciosa da rota.
    if (temHeader && body.idempotency_key !== undefined && body.idempotency_key !== headerKey) {
      throw new AppError('INVALID_REQUEST', {
        message: 'A Idempotency-Key do cabeçalho difere da enviada no corpo.',
        details: { origin: 'header_e_corpo' },
      });
    }

    const idemKey =
      temHeader && typeof headerKey === 'string'
        ? headerKey
        : body.idempotency_key;

    if (!idemKey || idemKey.length < 16 || idemKey.length > 128) {
      throw new AppError('INVALID_REQUEST', {
        message: 'Idempotency-Key é obrigatória (16 a 128 caracteres).',
      });
    }

    // O cabeçalho tem precedência; o middleware já o validou. O fallback é o
    // trace gerado no onRequest, para que response, log e auditoria concordem.
    const traceId =
      validarTraceId(request.headers['x-trace-id'])
      ?? validarTraceId(body.trace_id)
      ?? request.traceId;

    const [appRow] = await adminDb
      .select({ id: apps.id })
      .from(apps)
      .where(eq(apps.code, claims.appId))
      .limit(1);
    if (!appRow) throw new AppError('APP_NOT_ENABLED');

    const response: ExecuteResponse = await executar({
      claims,
      appUuid: appRow.id,
      resolved,
      parameters: body.parameters,
      traceId,
      idemKey,
      startedAtMs,
    });

    // Fase 1 é síncrona: não existe caminho que devolva 202.
    return reply.send(response);
  });
}
