import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminDb, resetDb } from '../helpers/db.js';
import { seedFase1 } from '../helpers/seed.js';
import { auditLogs } from '../../src/db/schema.js';
import { emitirToken } from '../../src/modules/auth/token.service.js';
import { descriptografarSecreto } from '../../src/modules/connectors/secret-provider.js';
import { app } from '../../src/server/app.js';

let s: Awaited<ReturnType<typeof seedFase1>>;

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();
});

afterAll(async () => {
  await app.close();
  await adminDb.$client.end();
});

describe('provisionamento de segredo de conta de e-mail', () => {
  it('cifra a senha no Core e devolve apenas a referência v2', async () => {
    const token = emitirToken({
      subjectType: 'user',
      subjectId: s.usuario.id,
      appId: 'APLICOM_CLASSIXMAIL',
      tenantId: s.empresaA.id,
      scope: 'full',
    });

    const resposta = await app.inject({
      method: 'POST',
      url: '/api/v1/connectors/email-accounts/secret',
      headers: { authorization: `Bearer ${token}` },
      payload: { password: 'senha-imap-secreta' },
    });

    expect(resposta.statusCode).toBe(201);
    const corpo = resposta.json() as { secret_ref: string; secret_key: string };
    expect(corpo.secret_key).toBe('password');
    expect(corpo.secret_ref.startsWith(`v2:${s.empresaA.id}:`)).toBe(true);
    expect(corpo.secret_ref).not.toContain('senha-imap-secreta');
    expect(descriptografarSecreto(corpo.secret_ref, s.empresaA.id))
      .toEqual({ password: 'senha-imap-secreta' });

    const [auditoria] = await adminDb
      .select()
      .from(auditLogs)
      .where(and(
        eq(auditLogs.tenantId, s.empresaA.id),
        eq(auditLogs.action, 'connectors.email_account.secret_provisioned'),
      ))
      .limit(1);
    expect(auditoria).toBeDefined();
    const serializado = JSON.stringify(auditoria?.after);
    expect(serializado).not.toContain('senha-imap-secreta');
    expect(serializado).not.toContain(corpo.secret_ref);
  });

  it('nega token de máquina e corpo inválido sem gravar segredo', async () => {
    const maquina = emitirToken({
      subjectType: 'app',
      subjectId: s.classixmail.id,
      appId: 'APLICOM_CLASSIXMAIL',
      tenantId: s.empresaA.id,
      scope: 'full',
    });
    const comMaquina = await app.inject({
      method: 'POST',
      url: '/api/v1/connectors/email-accounts/secret',
      headers: { authorization: `Bearer ${maquina}` },
      payload: { password: 'senha-imap-secreta' },
    });
    expect(comMaquina.statusCode).toBe(403);
    expect(comMaquina.json().error.code).toBe('NOT_ENTITLED');

    const pessoa = emitirToken({
      subjectType: 'user',
      subjectId: s.usuario.id,
      appId: 'APLICOM_CLASSIXMAIL',
      tenantId: s.empresaA.id,
      scope: 'full',
    });
    const invalido = await app.inject({
      method: 'POST',
      url: '/api/v1/connectors/email-accounts/secret',
      headers: { authorization: `Bearer ${pessoa}` },
      payload: { password: '' },
    });
    expect(invalido.statusCode).toBe(400);

    const semToken = await app.inject({
      method: 'POST',
      url: '/api/v1/connectors/email-accounts/secret',
      payload: { password: 'senha-imap-secreta' },
    });
    expect(semToken.statusCode).toBe(401);
  });
});
