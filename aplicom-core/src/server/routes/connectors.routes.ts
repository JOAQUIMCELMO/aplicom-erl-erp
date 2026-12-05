import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { tenantDb } from '../../db/tenant-transaction.js';
import { registrarEvento } from '../../modules/audit/audit.service.js';
import { criptografarSecreto } from '../../modules/connectors/secret-provider.js';
import { AppError } from '../../shared/errors.js';

const segredoEmailSchema = z.object({
  password: z.string().min(1).max(1024),
}).strict();

function sujeitoUuid(sub: string): string {
  return sub.split(':').slice(1).join(':');
}

/**
 * Provisiona a senha IMAP no cofre local do Core. O aplicativo recebe apenas
 * a referência v2 (ciphertext vinculado ao tenant) e a guarda no lugar da
 * credencial. A senha em claro nunca é auditada, registrada em log ou devolvida.
 */
export async function connectorsRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/v1/connectors/email-accounts/secret', async (request, reply) => {
    const claims = request.auth;
    if (!claims) throw new AppError('UNAUTHORIZED');
    if (claims.subjectType !== 'user') {
      throw new AppError('NOT_ENTITLED', {
        message: 'Somente uma pessoa pode provisionar a senha de uma conta de e-mail.',
      });
    }

    const body = segredoEmailSchema.parse(request.body);
    const secretRef = criptografarSecreto({ password: body.password }, claims.tenantId);
    const actorId = sujeitoUuid(claims.sub);

    await tenantDb(claims.tenantId, (tx) => registrarEvento(tx, {
      tenantId: claims.tenantId,
      actorType: 'user',
      actorId,
      action: 'connectors.email_account.secret_provisioned',
      entityType: 'connector',
      entityId: actorId,
      traceId: request.traceId,
      after: {
        capability: 'email.inbox_sync',
        secret_key: 'password',
        secret_length: secretRef.length,
      },
    }));

    return reply.code(201).send({
      secret_ref: secretRef,
      secret_key: 'password',
      algorithm: 'aes-256-gcm',
    });
  });
}
