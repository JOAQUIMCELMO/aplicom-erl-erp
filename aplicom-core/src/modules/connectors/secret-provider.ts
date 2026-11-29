import {
  createCipheriv, createDecipheriv, hkdfSync, randomBytes,
} from 'node:crypto';
import type { ConnectorContext } from './connector.interface.js';
import { AppError } from '../../shared/errors.js';

/**
 * Nenhum segredo é entregue ao aplicativo e nenhum segredo fica no frontend.
 * A chave mestra é única (A04) e nunca sai do backend; para cada tenant derivamos
 * uma chave HKDF-SHA256 e vinculamos o ciphertext ao tenant via AAD.
 * Referências v1 (`iv:tag:ciphertext`) continuam legíveis para migração.
 */
export interface SecretProvider {
  resolver(
    ref: string,
    context: ConnectorContext,
  ): Promise<Record<string, string>>;
}

const PREFIXO_V2 = 'v2:';
const SALT = Buffer.from('aplicom:secrets:v2', 'utf8');

function chaveMestra(): Buffer {
  const raw = process.env.SECRETS_ENCRYPTION_KEY;
  if (!raw) {
    throw new AppError('CONNECTOR_UNAVAILABLE', {
      message: 'Cofre de segredos não configurado.',
    });
  }
  const decoded = Buffer.from(raw, 'base64');
  if (decoded.length !== 32) {
    throw new AppError('CONNECTOR_UNAVAILABLE', {
      message: 'Chave do cofre inválida.',
    });
  }
  return decoded;
}

function infoTenant(tenantId: string): Buffer {
  return Buffer.from(`aplicom:tenant:${tenantId}`, 'utf8');
}

function aadTenant(tenantId: string): Buffer {
  return Buffer.from(`aplicom:tenant:aad:${tenantId}`, 'utf8');
}

function chaveTenant(tenantId: string): Buffer {
  return Buffer.from(hkdfSync(
    'sha256', chaveMestra(), SALT, infoTenant(tenantId), 32,
  ));
}

function falha(mensagem: string): never {
  throw new AppError('CONNECTOR_UNAVAILABLE', { message: mensagem });
}

/**
 * Formato v2: `v2:<tenant_id>:<iv>:<tag>:<ciphertext>`.
 * Gravações novas devem informar `tenantId`; a forma sem tenant existe apenas
 * para leitura de referências antigas.
 */
export function criptografarSecreto(
  valor: Record<string, string>,
  tenantId?: string,
): string {
  if (tenantId !== undefined && tenantId.trim() === '') {
    falha('Tenant do cofre inválido.');
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv(
    'aes-256-gcm',
    tenantId ? chaveTenant(tenantId) : chaveMestra(),
    iv,
  );
  if (tenantId) cipher.setAAD(aadTenant(tenantId));

  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(valor), 'utf8'),
    cipher.final(),
  ]);
  const partes = [
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    encrypted.toString('base64'),
  ];
  return tenantId
    ? `${PREFIXO_V2}${tenantId}:${partes.join(':')}`
    : partes.join(':');
}

function decifrar(
  chave: Buffer,
  iv: string,
  tag: string,
  ciphertext: string,
  aad?: Buffer,
): Record<string, string> {
  const decipher = createDecipheriv(
    'aes-256-gcm', chave, Buffer.from(iv, 'base64'),
  );
  if (aad) decipher.setAAD(aad);
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(plain.toString('utf8')) as Record<string, string>;
}

/** Uma referência v2 só é aberta com o tenant que a criou. */
export function descriptografarSecreto(
  ref: string,
  tenantId?: string,
): Record<string, string> {
  const partes = ref.split(':');

  if (partes[0] === 'v2') {
    const [, refTenant, iv, tag, ciphertext] = partes;
    if (partes.length !== 5 || !refTenant || !iv || !tag || !ciphertext) {
      falha('Referência de segredo inválida.');
    }
    if (!tenantId || tenantId !== refTenant) {
      falha('Segredo pertence a outro tenant.');
    }
    return decifrar(
      chaveTenant(refTenant!), iv!, tag!, ciphertext!, aadTenant(refTenant!),
    );
  }

  const [iv, tag, ciphertext] = partes;
  if (partes.length !== 3 || !iv || !tag || !ciphertext) {
    falha('Referência de segredo inválida.');
  }
  return decifrar(chaveMestra(), iv!, tag!, ciphertext!);
}

export const localSecretProvider: SecretProvider = {
  async resolver(ref, context) {
    return descriptografarSecreto(ref, context.tenantId);
  },
};
