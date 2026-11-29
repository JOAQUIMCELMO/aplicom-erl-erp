import { codigoCanonicoAplicativo, type JwtClaims } from '@aplicom/base';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import { config } from '../config.js';
import { AppError } from '../errors.js';

/**
 * O APLICOM IAVENDAI não conhece a chave privada do Core: valida o token com o
 * JWKS público. Nenhuma credencial de fornecedor ou chave de assinatura vive
 * neste aplicativo.
 */
const jwks = createRemoteJWKSet(
  new URL(`${config.coreUrl}/.well-known/jwks.json`),
  { cacheMaxAge: 300_000, cooldownDuration: 30_000 },
);

const claimsSchema = z.object({
  sub: z.string().min(3),
  jti: z.string().min(1),
  app_id: z.string().min(1),
  tenant_id: z.uuid(),
  subject_type: z.enum(['user', 'app']),
  scope: z.enum(['full', 'mfa_pending']),
});

export interface IavendaiAuth {
  subjectType: 'user' | 'app';
  subjectId: string;
  appId: string;
  tenantId: string;
  scope: 'full' | 'mfa_pending';
  jti: string;
}

export async function verificarToken(token: string): Promise<IavendaiAuth> {
  let claims: z.infer<typeof claimsSchema>;
  try {
    const resultado = await jwtVerify(token, jwks, {
      issuer: config.issuer,
      audience: config.audience,
      algorithms: ['RS256'],
    });
    claims = claimsSchema.parse(resultado.payload as unknown as JwtClaims);
  } catch {
    throw new AppError('UNAUTHORIZED');
  }

  const appIdCanonico = codigoCanonicoAplicativo(claims.app_id);
  if (appIdCanonico !== config.appCode) throw new AppError('UNAUTHORIZED');
  if (claims.scope !== 'full') throw new AppError('UNAUTHORIZED');

  // Toda rota de domínio é operada por uma pessoa autenticada; tokens de
  // máquina existem apenas no canal interno Core ↔ aplicativo.
  if (claims.subject_type !== 'user') throw new AppError('UNAUTHORIZED');

  const subjectId = claims.sub.split(':').slice(1).join(':');
  if (!z.uuid().safeParse(subjectId).success) throw new AppError('UNAUTHORIZED');

  return {
    subjectType: claims.subject_type,
    subjectId,
    appId: appIdCanonico,
    tenantId: claims.tenant_id,
    scope: claims.scope,
    jti: claims.jti,
  };
}
