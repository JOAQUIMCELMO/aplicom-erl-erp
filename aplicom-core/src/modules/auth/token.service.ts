import { createSign, createVerify } from 'node:crypto';
import type { AccessTokenClaims, SubjectType, TokenScope } from '@aplicom/base';
import { env } from '../../config/env.js';
import { KEY_ID, keys } from '../../config/keys.js';
import { AppError } from '../../shared/errors.js';
import { newId } from '../../shared/ids.js';

const b64url = (value: string | Buffer): string => Buffer.from(value).toString('base64url');

export interface TokenInput {
  subjectType: SubjectType;
  subjectId: string;
  appId: string;
  tenantId: string;
  scope: TokenScope;
  expiresInSeconds?: number;
}

export function emitirToken(input: TokenInput): string {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + (input.expiresInSeconds ?? 3600);

  const claims: AccessTokenClaims = {
    iss: env.issuer,
    aud: env.audience,
    sub: `${input.subjectType}:${input.subjectId}`,
    jti: newId(),
    app_id: input.appId,
    tenant_id: input.tenantId,
    subject_type: input.subjectType,
    scope: input.scope,
    mfa_required: input.scope === 'mfa_pending',
    iat,
    exp,
  };

  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: KEY_ID }));
  const payload = b64url(JSON.stringify(claims));
  const signingInput = `${header}.${payload}`;
  const signature = createSign('RSA-SHA256')
    .update(signingInput)
    .sign(keys.privateKey)
    .toString('base64url');

  return `${signingInput}.${signature}`;
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('formato');

    const header = JSON.parse(
      Buffer.from(parts[0]!, 'base64url').toString('utf8'),
    ) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256' || header.kid !== KEY_ID) throw new Error('cabecalho');

    const valid = createVerify('RSA-SHA256')
      .update(`${parts[0]}.${parts[1]}`)
      .verify(keys.publicKey, Buffer.from(parts[2]!, 'base64url'));
    if (!valid) throw new Error('assinatura');

    const claims = JSON.parse(
      Buffer.from(parts[1]!, 'base64url').toString('utf8'),
    ) as AccessTokenClaims;

    if (claims.iss !== env.issuer || claims.aud !== env.audience) {
      throw new Error('emissor');
    }
    if (claims.exp <= Math.floor(Date.now() / 1000)) throw new Error('expirado');

    return claims;
  } catch {
    throw new AppError('UNAUTHORIZED');
  }
}
