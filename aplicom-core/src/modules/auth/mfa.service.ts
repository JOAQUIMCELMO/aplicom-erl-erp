import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { tenantDb } from '../../db/tenant-transaction.js';
import { userMfa } from '../../db/schema.js';
import { and, eq } from 'drizzle-orm';
import { AppError } from '../../shared/errors.js';
import { newId } from '../../shared/ids.js';
import {
  criptografarSecreto,
  descriptografarSecreto,
} from '../connectors/secret-provider.js';

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALFABETO[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALFABETO[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(secret: string): Buffer {
  const clean = secret.toUpperCase().replace(/=+$/, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = ALFABETO.indexOf(char);
    if (index < 0) throw new AppError('UNAUTHORIZED');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function totp(secret: string, timestampMs: number): string {
  const counter = Math.floor(timestampMs / 30_000);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', base32Decode(secret)).update(buffer).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const code =
    (((digest[offset]! & 0x7f) << 24) |
      ((digest[offset + 1]! & 0xff) << 16) |
      ((digest[offset + 2]! & 0xff) << 8) |
      (digest[offset + 3]! & 0xff)) %
    1_000_000;
  return String(code).padStart(6, '0');
}

export function gerarSecretTotp(): string {
  return base32Encode(randomBytes(20));
}

/** Código TOTP de um segredo em determinado instante (usado nos testes E2E). */
export function gerarCodigoTotp(
  secret: string,
  timestampMs: number = Date.now(),
): string {
  return totp(secret, timestampMs);
}

export async function verificarCodigoTotp(input: {
  userId: string;
  tenantId: string;
  code: string;
}): Promise<void> {
  const registro = await tenantDb(input.tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(userMfa)
      .where(
        and(
          eq(userMfa.tenantId, input.tenantId),
          eq(userMfa.userId, input.userId),
        ),
      )
      .limit(1);
    return row;
  });

  if (!registro) throw new AppError('UNAUTHORIZED');

  let secret: string;
  try {
    ({ secret } = descriptografarSecreto(
      registro.secretEncrypted, input.tenantId,
    ));
  } catch {
    // Registro legado em claro ou cifra corrompida: nunca usar o valor bruto.
    throw new AppError('UNAUTHORIZED', { message: 'Cadastro de MFA inválido.' });
  }
  if (!secret) {
    throw new AppError('UNAUTHORIZED', { message: 'Cadastro de MFA inválido.' });
  }

  const agora = Date.now();
  const candidatos = [-1, 0, 1].map((delta) =>
    totp(secret, agora + delta * 30_000),
  );

  const ok = candidatos.some((candidate) => {
    const a = Buffer.from(candidate);
    const b = Buffer.from(input.code);
    return a.length === b.length && timingSafeEqual(a, b);
  });

  if (!ok) throw new AppError('UNAUTHORIZED', { message: 'Código MFA inválido.' });
}

export async function registrarMfa(input: {
  userId: string;
  tenantId: string;
}): Promise<{ secret: string }> {
  const secret = gerarSecretTotp();
  await tenantDb(input.tenantId, async (tx) => {
    await tx.insert(userMfa).values({
      id: newId(),
      tenantId: input.tenantId,
      userId: input.userId,
      secretEncrypted: criptografarSecreto({ secret }, input.tenantId),
    });
  });
  return { secret };
}
