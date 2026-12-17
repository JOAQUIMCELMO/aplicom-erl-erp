import type { ExecuteResponse } from '@aplicom/base';
import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import { usage } from '../db/schema.js';
import { AppError } from '../errors.js';
import {
  codigoProtocoloValido, protocoloPrimario, type CodigoProtocolo,
} from '../core/protocolos.js';
import { assinaturaAtiva } from './assinaturas.js';

export interface DadosConsumo {
  projectId: string;
  capability: string;
  idempotencyKey: string;
  resposta: ExecuteResponse;
  agora?: Date;
  /** Referências opacas; nenhuma delas contém dado pessoal. */
  workflowRef?: string | null;
  originAppCode?: string | null;
  unidadeNegocioRef?: string | null;
  taskType?: string | null;
  attempt?: number;
  primaryErrorCode?: string | null;
  /** Código do protocolo aplicado; ausente usa OBDC, o primário. */
  codigoControle?: CodigoProtocolo | null;
}

export interface ConsumoRegistrado {
  id: string;
  capability: string;
  executionId: string;
  traceId: string;
  costInternalCents: number | null;
  chargeAllocatedCents: number | null;
  workflowRef: string | null;
  originAppCode: string | null;
  taskType: string | null;
  attempt: number;
  latencyMs: number | null;
  /** A4: informado pelo Core; null quando o Core não informa. */
  qualityScore: number | null;
  reaproveitado: boolean;
}

/** Nenhum valor é calculado localmente: só o que o Core devolveu, ou null. */
export function numeroDeCore(valor: unknown, min: number, max: number): number | null {
  return typeof valor === 'number'
    && Number.isFinite(valor)
    && valor >= min
    && valor <= max
    ? valor
    : null;
}

function inteiroDeCore(valor: unknown): number | null {
  return typeof valor === 'number'
    && Number.isSafeInteger(valor)
    && valor >= 0
    ? valor
    : null;
}

export function textoOpaco(valor: unknown, max: number, nome: string): string | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'string') {
    throw new AppError('INVALID_REQUEST', `${nome} deve ser texto.`);
  }
  const texto = valor.trim();
  if (texto.length === 0) return null;
  if (texto.length > max || /[\u0000-\u001f\u007f]/.test(texto)) {
    throw new AppError('INVALID_REQUEST', `${nome} é inválido.`);
  }
  return texto;
}

export function origemApp(valor: unknown): string | null {
  const texto = textoOpaco(valor, 40, 'origin_app_code');
  if (texto !== null && !/^[A-Z][A-Z0-9_]{1,39}$/.test(texto)) {
    throw new AppError('INVALID_REQUEST', 'origin_app_code é inválido.');
  }
  return texto;
}

export function tipoDeTarefa(valor: unknown): string | null {
  const texto = textoOpaco(valor, 80, 'task_type');
  if (texto !== null && !/^[a-z][a-z0-9_]*(\.[a-z0-9_]+){0,2}$/.test(texto)) {
    throw new AppError('INVALID_REQUEST', 'task_type é inválido.');
  }
  return texto;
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
    workflowRef: registro.workflowRef,
    originAppCode: registro.originAppCode,
    taskType: registro.taskType,
    attempt: registro.attempt,
    latencyMs: registro.latencyMs,
    qualityScore: registro.qualityScore,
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

  const attempt = dados.attempt ?? 0;
  if (!Number.isSafeInteger(attempt) || attempt < 0) {
    throw new AppError('INVALID_REQUEST', 'attempt deve ser inteiro não negativo.');
  }
  const codigoControle = dados.codigoControle ?? protocoloPrimario();
  if (!codigoProtocoloValido(codigoControle)) {
    throw new AppError('INVALID_REQUEST', 'Protocolo de controle desconhecido.');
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
    workflowRef: textoOpaco(dados.workflowRef, 128, 'workflow_ref'),
    originAppCode: origemApp(dados.originAppCode),
    unidadeNegocioRef: textoOpaco(dados.unidadeNegocioRef, 128, 'unidade_negocio_ref'),
    taskType: tipoDeTarefa(dados.taskType),
    attempt,
    primaryErrorCode: textoOpaco(dados.primaryErrorCode, 80, 'primary_error_code'),
    latencyMs: inteiroDeCore(dados.resposta.duration_ms),
    qualityScore: numeroDeCore(dadosCore['quality_score'], 0, 100),
    codigoControle,
    createdAt: agora,
  }).returning();

  return paraConsumo(registro!, false);
}
