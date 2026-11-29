import { eq } from 'drizzle-orm';
import type { ExecuteResponse } from '@aplicom/base';
import type { AuthContext } from '../../server/types.js';
import { tenantDb } from '../../db/tenant-transaction.js';
import { executions, outboxEvents } from '../../db/schema.js';
import { AppError, isAppError } from '../../shared/errors.js';
import { successEnvelope } from '../../shared/envelope.js';
import { newId } from '../../shared/ids.js';
import { obterConector } from '../connectors/runtime.js';
import type { ConnectorResult } from '../connectors/connector.interface.js';
import { registrarEvento, registrarExecucao } from '../audit/audit.service.js';
import { redactParameters } from '../audit/redaction.js';
import { registrarUso } from '../metering/ledger.service.js';
import { consumirQuota } from '../metering/quota.service.js';
import { avaliarPDP } from '../policy/pdp.js';
import type { ContextoPolitica } from '../policy/types.js';
import type { ResolvedCapability } from '../registry/capability.service.js';
import {
  buscarIdempotencia, hashRequest, salvarIdempotencia,
} from './idempotency.service.js';
import { validarParametros } from './parameters.validator.js';
import { withTimeout } from './timeout.js';
import { validarVersaoPublicada } from './version.validator.js';

export interface ExecuteServiceInput {
  claims: AuthContext;
  appUuid: string;
  resolved: ResolvedCapability;
  parameters: Record<string, unknown>;
  traceId: string;
  idemKey: string;
  startedAtMs: number;
}

function subjectUuid(claims: AuthContext): string {
  return claims.sub.split(':').slice(1).join(':');
}

/**
 * A auditoria de negação/falha sobrevive ao rollback da transação principal.
 * É gravada em transação de tenant separada, pelo mesmo motivo da divergência
 * do PDP: o evento de segurança não pode desaparecer junto com a execução.
 */
async function registrarFalhaAuditoria(input: {
  claims: AuthContext;
  tenantId: string;
  action: string;
  entityType: string;
  entityId?: string;
  traceId: string;
  after: Record<string, unknown>;
}): Promise<void> {
  try {
    await tenantDb(input.tenantId, async (tx) => {
      await registrarEvento(tx, {
        tenantId: input.tenantId,
        actorType: input.claims.subjectType === 'user' ? 'user' : 'app',
        actorId: subjectUuid(input.claims),
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        traceId: input.traceId,
        after: input.after,
      });
    });
  } catch (erro) {
    // Não transforma uma negação em 500: perde-se o log, não o bloqueio.
    console.error('[aplicom] falha ao gravar auditoria de segurança', {
      traceId: input.traceId,
      codigo: isAppError(erro) ? erro.code : 'INTERNAL_ERROR',
    });
  }
}

/**
 * A mutação de sucesso acontece em UMA transação de tenant: executions +
 * audit_logs + service_usage + outbox + idempotency + quota. Negações e falhas
 * gravam auditoria em transação separada para sobreviver ao rollback.
 */
export async function executar(input: ExecuteServiceInput): Promise<ExecuteResponse> {
  const { claims, resolved, parameters, traceId, idemKey } = input;
  const tenantId = claims.tenantId;
  const requestHash = hashRequest({
    capability: resolved.capabilityCode,
    parameters,
    tenant_id: tenantId,
    app_id: claims.appId,
  });

  const contexto: ContextoPolitica = {
    tenantId,
    appId: claims.appId,
    appUuid: input.appUuid,
    userId: claims.subjectType === 'user' ? subjectUuid(claims) : undefined,
    capabilityCode: resolved.capabilityCode,
    capabilityId: resolved.capabilityId,
    connectorVersionId: resolved.connectorVersionId,
    parameters,
  };

  return tenantDb(tenantId, async (tx) => {
    const anterior = await buscarIdempotencia(tx, {
      tenantId,
      appId: input.appUuid,
      key: idemKey,
    });
    if (anterior) {
      if (anterior.requestHash !== requestHash) {
        throw new AppError('IDEMPOTENCY_CONFLICT');
      }
      return anterior.responseSnapshot as unknown as ExecuteResponse;
    }

    const decisao = await avaliarPDP(contexto);
    if (!decisao.aprovado) {
      await registrarFalhaAuditoria({
        claims,
        tenantId,
        action: 'services.execute.denied',
        entityType: 'capability',
        entityId: resolved.capabilityId,
        traceId,
        after: {
          code: decisao.code ?? 'NOT_ENTITLED',
          motivos: decisao.motivos,
          capability: resolved.capabilityCode,
        },
      });
      throw new AppError(decisao.code ?? 'NOT_ENTITLED', {
        details: { motivos: decisao.motivos },
      });
    }

    const quota = await consumirQuota(tx, {
      tenantId,
      appId: input.appUuid,
      capabilityId: resolved.capabilityId,
      limite: resolved.includedLimit,
    });

    const executionId = newId();

    await tx.insert(executions).values({
      id: executionId,
      tenantId,
      appId: input.appUuid,
      userId: contexto.userId ?? null,
      capabilityId: resolved.capabilityId,
      capabilityCode: resolved.capabilityCode,
      connectorOperationId: resolved.operationId,
      connectorVersionId: resolved.connectorVersionId,
      idempotencyKey: idemKey,
      status: 'running',
      requestHash,
      inputRedacted: redactParameters(parameters) as Record<string, unknown>,
      traceId,
      startedAt: new Date(input.startedAtMs),
    });

    let resultado: ConnectorResult;
    try {
      // Depois do PDP (evita sondar o schema sem permissão) e antes do conector.
      validarParametros(resolved.inputSchema, parameters);
      const conector = obterConector(resolved.connectorCode);
      resultado = await withTimeout(
        (signal) => conector.execute({
          tenantId,
          appId: claims.appId,
          capabilityCode: resolved.capabilityCode,
          operationCode: resolved.operationCode,
          parameters,
          idempotencyKey: idemKey,
          timeoutMs: resolved.timeoutMs,
          signal,
        }),
        resolved.timeoutMs,
      );
      validarVersaoPublicada(resultado.version, resolved.connectorVersion);
    } catch (erro) {
      await registrarFalhaAuditoria({
        claims,
        tenantId,
        action: 'services.execute.failed',
        entityType: 'execution',
        entityId: executionId,
        traceId,
        after: {
          code: isAppError(erro) ? erro.code : 'INTERNAL_ERROR',
          capability: resolved.capabilityCode,
        },
      });
      throw erro;
    }

    const durationMs = Date.now() - input.startedAtMs;
    await tx
      .update(executions)
      .set({ status: 'completed', finishedAt: new Date(), durationMs })
      .where(eq(executions.id, executionId));

    await registrarExecucao(tx, {
      tenantId,
      actorType: claims.subjectType === 'user' ? 'user' : 'app',
      actorId: subjectUuid(claims),
      action: 'services.execute',
      entityId: executionId,
      traceId,
      after: {
        capability: resolved.capabilityCode,
        status: 'completed',
        connector_version: resolved.connectorVersion,
      },
    });

    await registrarUso(tx, {
      tenantId,
      appId: input.appUuid,
      capabilityId: resolved.capabilityId,
      executionId,
      costInternalCents: resolved.costInternalCents,
      chargeAllocatedCents: resolved.chargeAllocatedCents,
    });

    await tx.insert(outboxEvents).values({
      id: newId(),
      tenantId,
      aggregateType: 'execution',
      aggregateId: executionId,
      eventType: 'execution.completed',
      payload: {
        trace_id: traceId,
        capability: resolved.capabilityCode,
        status: 'completed',
      },
    });

    const response = successEnvelope({
      executionId,
      capability: resolved.capabilityCode,
      operationId: resolved.operationCode,
      status: 'completed',
      data: resultado.data,
      traceId,
      connectorVersion: resolved.connectorVersion,
      quota,
      durationMs,
    });

    await salvarIdempotencia(tx, {
      id: newId(),
      tenantId,
      appId: input.appUuid,
      key: idemKey,
      executionId,
      requestHash,
      response,
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000),
    });

    return response;
  });
}
