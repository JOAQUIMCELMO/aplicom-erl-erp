import { and, eq, inArray, isNull } from 'drizzle-orm';
import { adminDb } from '../../db/client.js';
import {
  capabilities, connectorOperations, connectorVersions, connectors,
  plans, servicePlans, services,
} from '../../db/schema.js';
import { AppError } from '../../shared/errors.js';

/** Limites do timeout síncrono publicado no catálogo (1 a 15 segundos). */
export const TIMEOUT_MS_MIN = 1;
export const TIMEOUT_MS_MAX = 15_000;

export interface ResolvedCapability {
  capabilityId: string;
  capabilityCode: string;
  operationId: string;
  operationCode: string;
  connectorVersionId: string;
  connectorVersion: string;
  connectorCode: string;
  manifest: Record<string, unknown>;
  inputSchema: Record<string, unknown>;
  timeoutMs: number;
  costInternalCents: number;
  chargeAllocatedCents: number;
  includedLimit: number;
}

async function montar(capabilityId: string, operationCode?: string) {
  const [cap] = await adminDb
    .select()
    .from(capabilities)
    .where(and(eq(capabilities.id, capabilityId), isNull(capabilities.deletedAt)))
    .limit(1);
  if (!cap) return null;

  let operation: typeof connectorOperations.$inferSelect | undefined;
  if (operationCode) {
    const [encontrada] = await adminDb
      .select()
      .from(connectorOperations)
      .where(
        and(
          eq(connectorOperations.capabilityId, cap.id),
          eq(connectorOperations.code, operationCode),
          isNull(connectorOperations.deletedAt),
        ),
      )
      .limit(1);
    operation = encontrada;
  } else {
    // Forma canônica não traz operation_id: exatamente uma operação ativa é
    // inequívoca. Zero ou duas são ambiguidade — nunca "a primeira".
    const operacoes = await adminDb
      .select()
      .from(connectorOperations)
      .where(and(
        eq(connectorOperations.capabilityId, cap.id),
        isNull(connectorOperations.deletedAt),
      ))
      .limit(2);
    if (operacoes.length !== 1) return null;
    operation = operacoes[0];
  }
  if (!operation) return null;

  const [version] = await adminDb
    .select()
    .from(connectorVersions)
    .where(and(
      eq(connectorVersions.id, operation.connectorVersionId),
      isNull(connectorVersions.deletedAt),
    ))
    .limit(1);
  if (!version) return null;

  const [connector] = await adminDb
    .select()
    .from(connectors)
    .where(and(
      eq(connectors.id, version.connectorId),
      isNull(connectors.deletedAt),
    ))
    .limit(1);
  if (!connector) return null;

  const [plano] = await adminDb
    .select({
      includedLimit: servicePlans.includedLimit,
      costInternalCents: servicePlans.costInternalCents,
      chargeAllocatedCents: servicePlans.chargeAllocatedCents,
    })
    .from(servicePlans)
    .innerJoin(plans, eq(servicePlans.planId, plans.id))
    .where(and(
      eq(servicePlans.capabilityId, cap.id),
      eq(plans.status, 'active'),
      isNull(servicePlans.deletedAt),
      isNull(plans.deletedAt),
    ))
    .limit(1);

  if (!plano) {
    // Sem oferta ativa não há cota nem preço: negar com erro claro, nunca
    // deixar includedLimit = 0 virar QUOTA_EXCEEDED no consumidor.
    throw new AppError('CAPABILITY_NOT_PUBLISHED', {
      message: 'A capacidade não possui um plano de serviço ativo.',
    });
  }

  if (
    !Number.isInteger(operation.timeoutMs)
    || operation.timeoutMs < TIMEOUT_MS_MIN
    || operation.timeoutMs > TIMEOUT_MS_MAX
  ) {
    // Configuração inválida do catálogo: 0 daria timeout imediato e um valor
    // muito alto prenderia a consulta síncrona. Nunca silenciosamente corrigir.
    throw new AppError('CAPABILITY_NOT_PUBLISHED', {
      message: `Timeout da operação fora do intervalo permitido (${TIMEOUT_MS_MIN} a ${TIMEOUT_MS_MAX} ms).`,
    });
  }

  return {
    capabilityId: cap.id,
    capabilityCode: cap.code,
    operationId: operation.id,
    operationCode: operation.code,
    connectorVersionId: version.id,
    connectorVersion: version.version,
    connectorCode: connector.code,
    manifest: version.manifest as Record<string, unknown>,
    inputSchema: operation.inputSchema as Record<string, unknown>,
    timeoutMs: operation.timeoutMs,
    costInternalCents: plano.costInternalCents,
    chargeAllocatedCents: plano.chargeAllocatedCents,
    includedLimit: plano.includedLimit,
  } satisfies ResolvedCapability;
}

export async function resolverPorCapability(
  code: string,
): Promise<ResolvedCapability | null> {
  const [cap] = await adminDb
    .select()
    .from(capabilities)
    .where(and(eq(capabilities.code, code), isNull(capabilities.deletedAt)))
    .limit(1);
  return cap ? montar(cap.id) : null;
}

/** D18: forma legada aceita por uma versão e normalizada para capability. */
export async function resolverLegado(
  serviceId: string,
  operationId: string,
): Promise<ResolvedCapability | null> {
  const [service] = await adminDb
    .select()
    .from(services)
    .where(and(eq(services.code, serviceId), isNull(services.deletedAt)))
    .limit(1);
  if (!service) return null;

  const caps = await adminDb
    .select({ id: capabilities.id })
    .from(capabilities)
    .where(
      and(eq(capabilities.serviceId, service.id), isNull(capabilities.deletedAt)),
    );
  if (caps.length === 0) return null;

  // A operação, não a ordem das capabilities, define a capacidade legada.
  const operacoes = await adminDb
    .select({ capabilityId: connectorOperations.capabilityId })
    .from(connectorOperations)
    .where(and(
      inArray(connectorOperations.capabilityId, caps.map((c) => c.id)),
      eq(connectorOperations.code, operationId),
      isNull(connectorOperations.deletedAt),
    ))
    .limit(2);
  if (operacoes.length !== 1) return null;

  const cap = caps.find((c) => c.id === operacoes[0]!.capabilityId);
  if (!cap) return null;

  return montar(cap.id, operationId);
}

export async function resolverOuFalhar(
  input: { capability?: string; serviceId?: string; operationId?: string },
): Promise<ResolvedCapability> {
  const canonical = typeof input.capability === 'string' && input.capability.length > 0;
  const legacy = typeof input.serviceId === 'string' && input.serviceId.length > 0
    && typeof input.operationId === 'string' && input.operationId.length > 0;

  if (canonical && (input.serviceId || input.operationId)) {
    throw new AppError('INVALID_REQUEST', {
      message: 'Não é possível misturar capability com service_id/operation_id.',
    });
  }
  if (!canonical && !legacy) {
    throw new AppError('INVALID_REQUEST', {
      message: 'Informe capability ou service_id com operation_id.',
    });
  }

  const resolved = canonical
    ? await resolverPorCapability(input.capability!)
    : await resolverLegado(input.serviceId!, input.operationId!);

  if (!resolved) {
    throw new AppError('CAPABILITY_NOT_PUBLISHED', {
      message: 'Capacidade ou operação não encontrada no catálogo.',
    });
  }
  return resolved;
}
