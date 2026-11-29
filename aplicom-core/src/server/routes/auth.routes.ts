import { codigoCanonicoAplicativo } from '@aplicom/base';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { adminDb } from '../../db/client.js';
import { tenantDb } from '../../db/tenant-transaction.js';
import {
  appCredentials, appTenants, apps, tenants, users,
} from '../../db/schema.js';
import { emitirToken } from '../../modules/auth/token.service.js';
import { revogar } from '../../modules/auth/revocation.service.js';
import { verificarCodigoTotp } from '../../modules/auth/mfa.service.js';
import { verificarSenha } from '../../modules/auth/password.service.js';
import {
  identificadorRateLimit,
  registrarTentativa,
} from '../../modules/auth/rate-limit.service.js';
import { AppError } from '../../shared/errors.js';

const tokenSchema = z.object({
  grant_type: z.literal('client_credentials'),
  client_id: z.string().min(1),
  client_secret: z.string().min(1),
});

const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
  tenant_id: z.uuid(),
  application_id: z.string().min(1),
  mfa_code: z.string().length(6).optional(),
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  /** D2: credencial por aplicativo + empresa; tenant_id vem do token. */
  app.post('/api/v1/auth/token', async (request, reply) => {
    const body = tokenSchema.parse(request.body);
    await registrarTentativa(
      'token',
      identificadorRateLimit(request, body.client_id),
    );

    // Caminho confiável de identidade: precisa localizar a credencial antes
    // de existir contexto de tenant. Não é acesso a dado de negócio.
    const [cred] = await adminDb
      .select()
      .from(appCredentials)
      .where(eq(appCredentials.clientId, body.client_id))
      .limit(1);

    if (
      !cred ||
      cred.revokedAt ||
      (cred.expiresAt && cred.expiresAt < new Date()) ||
      !(await verificarSenha(body.client_secret, cred.secretHash))
    ) {
      throw new AppError('UNAUTHORIZED');
    }

    const [appRow] = await adminDb
      .select()
      .from(apps)
      .where(eq(apps.id, cred.appId))
      .limit(1);
    const [tenant] = await adminDb
      .select()
      .from(tenants)
      .where(eq(tenants.id, cred.tenantId))
      .limit(1);

    if (!appRow || appRow.status !== 'active') {
      throw new AppError('APP_NOT_ENABLED');
    }
    if (!tenant || tenant.status !== 'active') {
      throw new AppError('TENANT_SUSPENDED');
    }

    const accessToken = emitirToken({
      subjectType: 'app',
      subjectId: cred.appId,
      appId: appRow.code,
      tenantId: cred.tenantId,
      scope: 'full',
    });

    return reply.send({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'full',
    });
  });

  /** D9: o próprio Aplicom autentica a pessoa. D13: MFA local quando ativo. */
  app.post('/api/v1/auth/login', async (request, reply) => {
    const body = loginSchema.parse(request.body);
    await registrarTentativa(
      'login',
      identificadorRateLimit(request, body.email, body.tenant_id),
    );

    // O aplicativo é obrigatório: o token de pessoa também carrega app_id e
    // precisa apontar para um aplicativo real, ativo e habilitado no tenant.
    const [appRow] = await adminDb
      .select({ id: apps.id, code: apps.code, status: apps.status })
      .from(apps)
      .where(and(
        eq(apps.code, codigoCanonicoAplicativo(body.application_id)),
        isNull(apps.deletedAt),
      ))
      .limit(1);
    const [vinculo] = appRow
      ? await adminDb
          .select({ id: appTenants.id })
          .from(appTenants)
          .where(
            and(
              eq(appTenants.appId, appRow.id),
              eq(appTenants.tenantId, body.tenant_id),
              eq(appTenants.status, 'active'),
            ),
          )
          .limit(1)
      : [undefined];
    const [tenant] = await adminDb
      .select({ status: tenants.status })
      .from(tenants)
      .where(eq(tenants.id, body.tenant_id))
      .limit(1);

    if (!appRow || appRow.status !== 'active' || !vinculo) {
      throw new AppError('APP_NOT_ENABLED');
    }
    if (!tenant || tenant.status !== 'active') {
      throw new AppError('TENANT_SUSPENDED');
    }

    const user = await tenantDb(body.tenant_id, async (tx) => {
      const [row] = await tx
        .select()
        .from(users)
        .where(and(eq(users.email, body.email), isNull(users.deletedAt)))
        .limit(1);
      return row;
    });

    if (
      !user ||
      !user.passwordHash ||
      !(await verificarSenha(body.password, user.passwordHash))
    ) {
      throw new AppError('UNAUTHORIZED');
    }

    if (user.mfaEnabled) {
      if (!body.mfa_code) {
        const accessToken = emitirToken({
          subjectType: 'user',
          subjectId: user.id,
          appId: appRow.code,
          tenantId: user.tenantId,
          scope: 'mfa_pending',
          expiresInSeconds: 300,
        });
        return reply.send({
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: 300,
          mfa_required: true,
        });
      }
      await verificarCodigoTotp({
        userId: user.id,
        tenantId: user.tenantId,
        code: body.mfa_code,
      });
    }

    const accessToken = emitirToken({
      subjectType: 'user',
      subjectId: user.id,
      appId: appRow.code,
      tenantId: user.tenantId,
      scope: 'full',
    });

    return reply.send({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      mfa_required: false,
    });
  });

  app.post('/api/v1/auth/mfa/verify', async (request, reply) => {
    const body = z.object({ code: z.string().length(6) }).parse(request.body);
    const claims = request.auth;
    if (!claims) throw new AppError('UNAUTHORIZED');
    // M19: /mfa/verify existe apenas para concluir um login em duas etapas.
    // Um token `full` já passou pelo segundo fator e não pode reabrir a etapa.
    if (claims.scope !== 'mfa_pending') {
      throw new AppError('UNAUTHORIZED', {
        message: 'A verificação em duas etapas exige um token pendente de MFA.',
      });
    }

    const userId = claims.sub.split(':').slice(1).join(':');
    await registrarTentativa(
      'mfa_verify',
      identificadorRateLimit(request, claims.sub),
    );
    await verificarCodigoTotp({
      userId,
      tenantId: claims.tenantId,
      code: body.code,
    });

    // O token apresentado no verify é descartado: o second factor foi usado
    // e o credential anterior não pode ser reaproveitado (D5).
    await revogar({
      jti: claims.jti,
      subjectType: claims.subjectType,
      subjectId: userId,
      tenantId: claims.tenantId,
      expiresAt: new Date(claims.exp * 1000),
    });

    return reply.send({
      access_token: emitirToken({
        subjectType: 'user',
        subjectId: userId,
        appId: claims.appId,
        tenantId: claims.tenantId,
        scope: 'full',
      }),
      token_type: 'Bearer',
      expires_in: 3600,
    });
  });

  /** D5: logout e revogação imediatos, tanto de pessoa quanto de máquina. */
  app.post('/api/v1/auth/logout', async (request, reply) => {
    const claims = request.auth;
    if (!claims) throw new AppError('UNAUTHORIZED');

    await revogar({
      jti: claims.jti,
      subjectType: claims.subjectType,
      subjectId: claims.sub.split(':').slice(1).join(':'),
      tenantId: claims.tenantId,
      expiresAt: new Date(claims.exp * 1000),
    });

    return reply.code(204).send();
  });
}
