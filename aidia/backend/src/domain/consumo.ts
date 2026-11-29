import type { ExecuteResponse } from '@aplicom/base';
import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { usage } from '../db/schema.js';
import { AppError } from '../errors.js';
import { assinaturaAtiva } from './assinaturas.js';

export interface DadosConsumo {
  projectId: string;
  capability: string;
  idempotencyKey: string;
  resposta: ExecuteResponse;
  agora?: Date;
}

export interface ConsumoRegistrado {
  id: string;
  capability: string;
  executionId: string;
  traceId: string;
  costInternalCents: number | null;
  chargeAllocatedCents: number | null;
  reaproveitado: boolean;
}

/** Nenhum valor é calculado localmente: só o que o Core devolveu, ou null. */
function inteiroDeCore(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0 ? valor : null;
}

function paraConsumo(
  registro: typeof usage.$inferSelect,
  reaproveitado: boolean,
): ConsumoRegistrado {
  return {
    id: registro.id,
    capability: registro.capability,
    executionId: registro.executionId,
    traceId: registro.traceId,
    costInternalCents: registro.costInternalCents,
    chargeAllocatedCents: registro.chargeAllocatedCents,
    reaproveitado,
  };
}

export async function buscarConsumoPorChave(
  tx: TenantDb,
  tenantId: string,
  idempotencyKey: string,
): Promise<ConsumoRegistrado | null> {
  const [registro] = await tx.select().from(usage).where(and(
    eq(usage.tenantId, tenantId),
    eq(usage.idempotencyKey, idempotencyKey),
  )).limit(1);
  return registro ? paraConsumo(registro, true) : null;
}

export async function registrarConsumo(
  tx: TenantDb,
  tenantId: string,
  dados: DadosConsumo,
): Promise<ConsumoRegistrado> {
  const agora = dados.agora ?? new Date();
  const [anterior] = await tx.select().from(usage).where(and(
    eq(usage.tenantId, tenantId),
    eq(usage.idempotencyKey, dados.idempotencyKey),
  )).limit(1);

  if (anterior) {
    if (anterior.executionId !== dados.resposta.execution_id) {
      throw new AppError('IDEMPOTENCY_CONFLICT', 'A chave de idempotência já foi usada para outra execução.');
    }
    return paraConsumo(anterior, true);
  }

  const assinatura = await assinaturaAtiva(tx, tenantId, agora);
  if (!assinatura) {
    throw new AppError('NOT_ENTITLED', 'Não há assinatura ativa para registrar consumo.');
  }

  const dadosCore = dados.resposta.data ?? {};
  const [registro] = await tx.insert(usage).values({
    id: uuidv7(),
    tenantId,
    projectId: dados.projectId,
    subscriptionId: assinatura.id,
    capability: dados.resposta.capability,
    executionId: dados.resposta.execution_id,
    traceId: dados.resposta.trace_id,
    idempotencyKey: dados.idempotencyKey,
    tokens: inteiroDeCore(dadosCore['tokens']) ?? 0,
    costInternalCents: inteiroDeCore(dadosCore['cost_internal_cents']),
    chargeAllocatedCents: inteiroDeCore(dadosCore['charge_allocated_cents']),
    createdAt: agora,
  }).returning();

  return paraConsumo(registro!, false);
}
