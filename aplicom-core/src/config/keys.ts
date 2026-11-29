import { createHash, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { isProduction } from './env.js';

function normalizePem(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return value.includes('\\n') ? value.replace(/\\n/g, '\n') : value;
}

function loadKeys() {
  const privatePem = normalizePem(process.env.JWT_PRIVATE_KEY);
  const publicPem = normalizePem(process.env.JWT_PUBLIC_KEY);

  if (privatePem && publicPem) {
    return { privateKey: privatePem, publicKey: publicPem, ephemeral: false };
  }

  if (isProduction()) {
    throw new Error(
      'JWT_PRIVATE_KEY e JWT_PUBLIC_KEY são obrigatórios em produção.',
    );
  }

  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  console.warn(
    '[aplicom] Chaves JWT efêmeras geradas apenas para desenvolvimento/teste. ' +
      'Defina JWT_PRIVATE_KEY e JWT_PUBLIC_KEY antes de ir para produção.',
  );

  return {
    privateKey: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    publicKey: pair.publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    ephemeral: true,
  };
}

export const keys = loadKeys();

export const KEY_ID = createHash('sha256')
  .update(keys.publicKey)
  .digest('hex')
  .slice(0, 16);

export function publicJwk() {
  const jwk = createPublicKey(keys.publicKey).export({ format: 'jwk' });
  return { ...jwk, kid: KEY_ID, use: 'sig', alg: 'RS256' };
}
