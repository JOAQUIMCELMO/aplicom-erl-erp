import { codigoCanonicoAplicativo, type JwtClaims } from '@aplicom/base';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import { config } from '../config.js';
import { AppError } from '../errors.js';

/** O token é validado pelo JWKS público do Core; nenhuma chave privada vive aqui. */
const jwks = createRemoteJWKSet(
  new URL(`${config.coreUrl}/.well-known/jwks.json`),
  { cacheMaxAge: 300_000, cooldownDuration: 30_000 },
);

const claims = z.object({
  sub: z.string().min(3),
  jti: z.string().min(1),
  app_id: z.string().min(1),
  tenant_id: z.uuid(),
  subject_type: z.enum(['user', 'app']),
  scope: z.enum(['full', 'mfa_pending']),
});

export interface Autenticacao {
  subjectType: 'user' | 'app';
  subjectId: string;
  appId: string;
  tenantId: string;
  jti: string;
}

export async function verificarToken(token: string): Promise<Autenticacao> {
  let dados: z.infer<typeof claims>;
  try {
    const verificado = await jwtVerify(token, jwks, {
      issuer: config.issuer,
      audience: config.audience,
      algorithms: ['RS256'],
    });
    dados = claims.parse(verificado.payload as unknown as JwtClaims);
  } catch {
    throw new AppError('UNAUTHORIZED');
  }

  const appCanonico = codigoCanonicoAplicativo(dados.app_id);
  if (appCanonico !== config.appCode) throw new AppError('UNAUTHORIZED');
  if (dados.scope !== 'full') throw new AppError('UNAUTHORIZED');
  if (dados.subject_type !== 'user') throw new AppError('UNAUTHORIZED');

  const subjectId = dados.sub.split(':').slice(1).join(':');
  if (!z.uuid().safeParse(subjectId).success) throw new AppError('UNAUTHORIZED');

  return {
    subjectType: dados.subject_type,
    subjectId,
    appId: appCanonico,
    tenantId: dados.tenant_id,
    jti: dados.jti,
  };
}
