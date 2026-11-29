import { lte } from 'drizzle-orm';
import { adminDb } from '../../db/client.js';
import { idempotencyRecords, revokedJti } from '../../db/schema.js';
import { isAppError } from '../../shared/errors.js';

const INTERVALO_MS = 60 * 60 * 1000;

let timer: NodeJS.Timeout | undefined;
let processando = false;

export interface ResultadoLimpeza {
  revogacoes: number;
  idempotencias: number;
}

/**
 * Remove registros cuja validade terminou. Revogação expirada não pode mais
 * negar token (a checagem em isRevoked já filtra) e sua retenção indefinida
 * feriria a minimização de dados. Idempotência expirada também é descartada.
 */
export async function limparExpirados(
  agora: Date = new Date(),
): Promise<ResultadoLimpeza> {
  const revogacoes = await adminDb
    .delete(revokedJti)
    .where(lte(revokedJti.expiresAt, agora))
    .returning({ jti: revokedJti.jti });

  const idempotencias = await adminDb
    .delete(idempotencyRecords)
    .where(lte(idempotencyRecords.expiresAt, agora))
    .returning({ id: idempotencyRecords.id });

  return {
    revogacoes: revogacoes.length,
    idempotencias: idempotencias.length,
  };
}

async function ciclo(): Promise<void> {
  if (processando) return;
  processando = true;
  try {
    await limparExpirados();
  } catch (erro) {
    console.error('[aplicom] falha no ciclo de limpeza', {
      codigo: isAppError(erro) ? erro.code : 'INTERNAL_ERROR',
    });
  } finally {
    processando = false;
  }
}

export function startCleanupWorker(): void {
  if (timer) return;
  void ciclo();
  timer = setInterval(() => void ciclo(), INTERVALO_MS);
  timer.unref();
}

export function stopCleanupWorker(): void {
  if (timer) clearInterval(timer);
  timer = undefined;
}
