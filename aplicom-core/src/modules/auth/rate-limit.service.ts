import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { HttpRequest } from '../../server/http.js';
import { adminDb } from '../../db/client.js';
import { authRateLimits } from '../../db/schema.js';
import { AppError } from '../../shared/errors.js';
import { newId } from '../../shared/ids.js';

const LIMITES = {
  token: { limite: 10, janelaMs: 60_000 },
  login: { limite: 10, janelaMs: 60_000 },
  mfa_verify: { limite: 5, janelaMs: 300_000 },
} as const;

export type BucketRateLimit = keyof typeof LIMITES;

/** IP e dados de identificação são transformados em hash antes de persistir. */
export function identificadorRateLimit(
  request: HttpRequest,
  ...partes: string[]
): string {
  return createHash('sha256')
    .update([request.ip, ...partes].join('|'))
    .digest('hex');
}

/**
 * Contador atômico por bucket + identificador. Um UPSERT evita corrida entre
 * requisições concorrentes e reinicia a janela quando ela expira.
 */
export async function registrarTentativa(
  bucket: BucketRateLimit,
  identificadorHash: string,
): Promise<void> {
  const config = LIMITES[bucket];
  const agora = new Date();
  const expiradaEm = new Date(agora.getTime() - config.janelaMs);

  const [linha] = await adminDb
    .insert(authRateLimits)
    .values({
      id: newId(),
      bucket,
      identifierHash: identificadorHash,
      windowStart: agora,
      count: 1,
    })
    .onConflictDoUpdate({
      target: [authRateLimits.bucket, authRateLimits.identifierHash],
      set: {
        count: sql<number>`case when ${authRateLimits.windowStart} <= ${expiradaEm}::timestamptz then 1 else ${authRateLimits.count} + 1 end`,
        windowStart: sql<Date>`case when ${authRateLimits.windowStart} <= ${expiradaEm}::timestamptz then ${agora}::timestamptz else ${authRateLimits.windowStart} end`,
        updatedAt: agora,
      },
    })
    .returning({
      count: authRateLimits.count,
      windowStart: authRateLimits.windowStart,
    });

  if (linha && linha.count > config.limite) {
    const decorrido = agora.getTime() - linha.windowStart.getTime();
    throw new AppError('RATE_LIMITED', {
      details: {
        bucket,
        retry_after_seconds: Math.max(
          0,
          Math.ceil((config.janelaMs - decorrido) / 1000),
        ),
      },
    });
  }
}
