import { describe, it, expect, beforeAll, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { app } from '../../src/server/app.js';
import { adminDb, tenantDb, resetDb } from '../helpers/db.js';
import { seedFase1 } from '../helpers/seed.js';
import { tokenDaMaquina, execute } from '../helpers/http.js';
import {
  appCredentials, executions, auditLogs, serviceUsage, revokedJti, outboxEvents,
  quotaCounters, plans, connectorOperations, appTenants,
} from '../../src/db/schema.js';
import * as rulesLayer from '../../src/modules/policy/rules.layer.js';
import { gerarCodigoTotp } from '../../src/modules/auth/mfa.service.js';
import { publicarPendentes } from '../../src/modules/execution/outbox.worker.js';
import { newId } from '../../src/shared/ids.js';
import {
  obterConector, registrarConector,
} from '../../src/modules/connectors/runtime.js';
import { versionProbeConnector } from '../helpers/version-probe.connector.js';
import { isRevoked } from '../../src/modules/auth/revocation.service.js';
import { limparExpirados } from '../../src/modules/maintenance/cleanup.worker.js';

let s: Awaited<ReturnType<typeof seedFase1>>;
let token: string;

beforeAll(async () => {
  // A suíte precisa ser repetível: sem limpeza, a segunda execução viola
  // as unicidades de slug de tenant e código de aplicativo.
  registrarConector(versionProbeConnector);
  await resetDb();
  s = await seedFase1();
  token = await tokenDaMaquina(s.clientId, s.clientSecret);
});

describe('Fase 1 — critérios de aceitação', () => {
  it('1. Admin ERL cria tenant, aplicativo e credencial', async () => {
    expect(s.empresaA.id).toBeDefined();
    expect(s.rcafacil.code).toBe('APLICOM_RCAFACIL');
    expect(s.clientId).toBe('rcafacil.empresa-a');

    const creds = await adminDb.query.appCredentials.findFirst({
      where: eq(appCredentials.clientId, s.clientId),
    });
    expect(creds?.secretHash).not.toContain('segredo-teste');
  });

  it('2. Aplicativo autentica no Core', async () => {
    const claims = JSON.parse(
      Buffer.from(token.split('.')[1], 'base64url').toString(),
    );
    expect(claims.app_id).toBe('APLICOM_RCAFACIL');
    expect(claims.tenant_id).toBe(s.empresaA.id);
    expect(claims.jti).toBeDefined();
  });

  it('3. Conector demo é registrado e executado', async () => {
    const res = await execute(
      { capability: 'email.send', parameters: { message: 'olá' } },
      token,
      { idempotencyKey: 'demo-0001-execucao-unica' },
    );
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.success).toBe(true);
    expect(body.data.echo).toBe('olá');
    expect(body.data.environment).toBe('demo');
    expect(body.data.hash).toBe(
      createHash('sha256').update('demo-0001-execucao-unica').digest('hex'),
    );
  });

  it('4. POST /services/execute aceita capability e Idempotency-Key', async () => {
    const res = await execute(
      { capability: 'email.send', parameters: { message: 'contrato' } },
      token,
      { idempotencyKey: 'demo-0002-contrato-oficial' },
    );
    expect(res.statusCode).toBe(200);
    expect(res.json().error).toBeNull();
  });

  it('5. PDP de dupla conferência aprova', async () => {
    const res = await execute(
      { capability: 'email.send', parameters: { message: 'pdp' } },
      token,
      { idempotencyKey: 'demo-0003-pdp-aprovado' },
    );
    expect(res.statusCode).toBe(200);
  });

  it('6. Resposta traz trace_id, connector_version e quota', async () => {
    const traceId = '018f3d10-9a21-7c88-bb4e-1b2c3d4e5f60';
    const res = await execute(
      { capability: 'email.send', parameters: { message: 'metadados' } },
      token,
      { idempotencyKey: 'demo-0004-metadados', traceId },
    );
    const body = res.json();
    expect(body.trace_id).toBe(traceId);
    expect(body.connector_version).toBe('1.0.0');
    expect(body.quota.remaining).toBeLessThan(body.quota.limit);
    expect(body.duration_ms).toBeGreaterThanOrEqual(0);
  });

  it('7. audit_logs e service_usage gravados na mesma transação', async () => {
    const idem = 'demo-0005-atomicidade';
    const resultado = await tenantDb(s.empresaA.id, async (tx) => {
      const resposta = await execute(
        { capability: 'email.send', parameters: { message: 'atomicidade' } },
        token,
        { idempotencyKey: idem },
      );
      const [exec] = await tx.select().from(executions)
        .where(eq(executions.idempotencyKey, idem));
      const auditoria = await tx.select().from(auditLogs)
        .where(eq(auditLogs.traceId, exec.traceId));
      const uso = await tx.select().from(serviceUsage)
        .where(eq(serviceUsage.executionId, exec.id));
      return {
        status: resposta.statusCode,
        auditoria,
        uso,
        exec,
        duracao: (resposta.json() as { duration_ms: number }).duration_ms,
      };
    });

    expect(resultado.status).toBe(200);
    expect(resultado.exec?.status).toBe('completed');
    expect(resultado.exec?.finishedAt).toBeDefined();
    expect(resultado.exec?.durationMs).toBe(resultado.duracao);
    expect(resultado.auditoria).toHaveLength(1);
    expect(resultado.uso).toHaveLength(1);
    expect(resultado.uso[0].costInternalCents).toBe(7);
    expect(resultado.uso[0].chargeAllocatedCents).toBe(10);
  });

  it('8. Usuário final faz login com MFA, logout e revogação imediata', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        email: s.userEmail,
        password: s.userPassword,
        tenant_id: s.empresaA.id,
        application_id: s.rcafacil.code,
      },
    });
    expect(login.statusCode).toBe(200);
    expect(login.json().mfa_required).toBe(true);

    const pendingToken = login.json().access_token as string;
    const codigo = () => gerarCodigoTotp(s.mfaSecret);

    const verify = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/verify',
      headers: { authorization: `Bearer ${pendingToken}` },
      payload: { code: codigo() },
    });
    expect(verify.statusCode).toBe(200);
    const userToken = verify.json().access_token as string;

    const tokenFull = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/verify',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { code: codigo() },
    });
    expect(tokenFull.statusCode).toBe(401);
    expect(tokenFull.json().error.code).toBe('UNAUTHORIZED');

    const reuso = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/verify',
      headers: { authorization: `Bearer ${pendingToken}` },
      payload: { code: codigo() },
    });
    expect(reuso.statusCode).toBe(401);

    const logout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { authorization: `Bearer ${userToken}` },
    });
    expect(logout.statusCode).toBe(204);

    const depois = await execute(
      { capability: 'email.send', parameters: { message: 'apos logout' } },
      userToken,
      { idempotencyKey: 'demo-0006-apos-logout' },
    );
    expect(depois.statusCode).toBe(401);

    const jti = JSON.parse(
      Buffer.from(userToken.split('.')[1], 'base64url').toString(),
    ).jti;
    const revogado = await adminDb.query.revokedJti.findFirst({
      where: eq(revokedJti.jti, jti),
    });
    expect(revogado).toBeDefined();
  });

  it('Revogação expirada deixa de valer e é removida pela limpeza', async () => {
    const expirado = 'jti-expirado-teste';
    const ativo = 'jti-ativo-teste';
    await adminDb.insert(revokedJti).values([
      {
        jti: expirado,
        subjectType: 'app',
        subjectId: s.rcafacil.id,
        tenantId: s.empresaA.id,
        expiresAt: new Date('2020-01-01T00:00:00Z'),
      },
      {
        jti: ativo,
        subjectType: 'app',
        subjectId: s.rcafacil.id,
        tenantId: s.empresaA.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    ]);

    expect(await isRevoked(expirado)).toBe(false);
    expect(await isRevoked(ativo)).toBe(true);

    const limpos = await limparExpirados();
    expect(limpos.revogacoes).toBeGreaterThanOrEqual(1);

    const restante = await adminDb.query.revokedJti.findFirst({
      where: eq(revokedJti.jti, expirado),
    });
    expect(restante).toBeUndefined();
    expect(await isRevoked(ativo)).toBe(true);
  });

  it('9. tenant_id divergente no corpo resulta em 403', async () => {
    const res = await execute({
      capability: 'email.send',
      tenant_id: s.empresaB.id,
      parameters: { message: 'tenant divergente' },
    }, token, { idempotencyKey: 'demo-0007-tenant-divergente' });

    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('TENANT_MISMATCH');
  });

  it('10. Repetir Idempotency-Key não duplica execução', async () => {
    const key = 'demo-0008-idempotencia';
    const payload = { capability: 'email.send', parameters: { message: 'uma vez' } };

    const primeiro = await execute(payload, token, { idempotencyKey: key });
    const segundo = await execute(payload, token, { idempotencyKey: key });

    expect(primeiro.statusCode).toBe(200);
    expect(segundo.statusCode).toBe(200);
    expect(segundo.json()).toEqual(primeiro.json());

    const linhas = await adminDb.select().from(executions)
      .where(eq(executions.idempotencyKey, key));
    expect(linhas).toHaveLength(1);
  });
});

describe('Testes complementares de segurança', () => {
  it('Conflito de idempotência com payload diferente → 409', async () => {
    const key = 'demo-0009-conflito';
    await execute(
      { capability: 'email.send', parameters: { message: 'A' } },
      token, { idempotencyKey: key },
    );
    const res = await execute(
      { capability: 'email.send', parameters: { message: 'B' } },
      token, { idempotencyKey: key },
    );
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('PDP em divergência nega e registra ocorrência e auditoria', async () => {
    const traceId = 'trace-divergencia-com-auditoria';
    const spy = vi.spyOn(rulesLayer, 'avaliarRegras').mockResolvedValue({
      aprovado: true, motivos: [],
    });
    const res = await execute(
      { capability: 'email.send', parameters: { message: 'divergencia' } },
      token, { idempotencyKey: 'demo-0010-divergencia', traceId },
    );
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('PDP_DISAGREEMENT');
    spy.mockRestore();

    const trilha = await tenantDb(s.empresaA.id, async (tx) =>
      tx.select().from(auditLogs).where(eq(auditLogs.traceId, traceId)),
    );
    expect(trilha).toHaveLength(1);
    expect(trilha[0]?.action).toBe('services.execute.denied');
  });

  it('message acima de 4096 caracteres é recusada antes do conector', async () => {
    const res = await execute(
      { capability: 'email.send', parameters: { message: 'x'.repeat(4097) } },
      token, { idempotencyKey: 'demo-0026-message-muito-longa' },
    );
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('INVALID_PARAMETERS');
  });

  it('Falha de conector gera auditoria mesmo com rollback', async () => {
    const traceId = 'trace-falha-de-conector-auditada';
    const res = await execute(
      { capability: 'email.send', parameters: { outro: 'sem message' } },
      token, { idempotencyKey: 'demo-0012-falha-conector', traceId },
    );
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('INVALID_PARAMETERS');

    const trilha = await tenantDb(s.empresaA.id, async (tx) =>
      tx.select().from(auditLogs).where(eq(auditLogs.traceId, traceId)),
    );
    expect(trilha).toHaveLength(1);
    expect(trilha[0]?.action).toBe('services.execute.failed');
  });

  it('Registro de conector existente é recusado', () => {
    expect(() => registrarConector(obterConector('demo_echo')))
      .toThrow(/Já existe um conector registrado/);
  });

  it('Versão divergente do catálogo falha e não define a resposta', async () => {
    const traceId = 'trace-versao-divergente-do-catalogo';
    const res = await execute(
      {
        capability: 'email.version_probe',
        parameters: { message: 'versao divergente' },
      },
      token, { idempotencyKey: 'demo-0013-versao-divergente', traceId },
    );

    expect(res.statusCode).toBe(500);
    expect(res.json().error.code).toBe('INTERNAL_ERROR');
    expect(res.json()).not.toHaveProperty('data');

    const trilha = await tenantDb(s.empresaA.id, async (tx) =>
      tx.select().from(auditLogs).where(eq(auditLogs.traceId, traceId)),
    );
    expect(trilha).toHaveLength(1);
    expect(trilha[0]?.action).toBe('services.execute.failed');
  });

  it('Timeout aborta o conector e gera auditoria de falha', async () => {
    const traceId = 'trace-timeout-do-conector';
    const res = await execute(
      {
        capability: 'email.version_probe',
        parameters: { message: 'demora' },
      },
      token, { idempotencyKey: 'demo-0021-timeout', traceId },
    );

    expect(res.statusCode).toBe(504);
    expect(res.json().error.code).toBe('EXECUTION_TIMEOUT');

    const trilha = await tenantDb(s.empresaA.id, async (tx) =>
      tx.select().from(auditLogs).where(eq(auditLogs.traceId, traceId)),
    );
    expect(trilha).toHaveLength(1);
    expect(trilha[0]?.action).toBe('services.execute.failed');
  });

  it('Timeout_ms fora de 1 a 15000 é recusado no catálogo', async () => {
    const [operacao] = await adminDb.select().from(connectorOperations)
      .where(eq(connectorOperations.code, 'probe'))
      .limit(1);
    expect(operacao).toBeDefined();
    const original = operacao!.timeoutMs;

    const resultados: Awaited<ReturnType<typeof execute>>[] = [];
    try {
      for (const invalido of [0, -1, 15_001]) {
        await adminDb.update(connectorOperations)
          .set({ timeoutMs: invalido })
          .where(eq(connectorOperations.id, operacao!.id));
        resultados.push(await execute(
          {
            capability: 'email.version_probe',
            parameters: { message: 'timeout invalido' },
          },
          token, { idempotencyKey: `demo-0022-timeout-${invalido}` },
        ));
      }
    } finally {
      await adminDb.update(connectorOperations)
        .set({ timeoutMs: original })
        .where(eq(connectorOperations.id, operacao!.id));
    }

    expect(resultados).toHaveLength(3);
    for (const res of resultados) {
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    }
  });

  it('Consulta de execução devolve o error_code gravado', async () => {
    const id = newId();
    const traceId = 'trace-erro-gravado-execucao';
    await tenantDb(s.empresaA.id, async (tx) => {
      await tx.insert(executions).values({
        id,
        tenantId: s.empresaA.id,
        appId: s.rcafacil.id,
        capabilityId: s.capability.id,
        idempotencyKey: 'consulta-erro-gravado',
        status: 'failed',
        requestHash: 'hash-teste',
        traceId,
        errorCode: 'EXECUTION_TIMEOUT',
      });
    });

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/executions/${id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().error).toMatchObject({
      code: 'EXECUTION_TIMEOUT',
      retryable: true,
      details: null,
    });
    expect(res.json().error.message).toBe('A operação excedeu o tempo limite.');
  });

  it('Consulta devolve o snapshot da resposta e os parâmetros redigidos', async () => {
    const chave = 'demo-0024-consulta-snapshot';
    await execute(
      { capability: 'email.send', parameters: { message: 'consulta snapshot' } },
      token, { idempotencyKey: chave },
    );

    const [row] = await tenantDb(s.empresaA.id, async (tx) =>
      tx.select().from(executions)
        .where(eq(executions.idempotencyKey, chave))
        .limit(1),
    );
    expect(row).toBeDefined();

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/executions/${row!.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      capability: 'email.send',
      data: { echo: 'consulta snapshot' },
      input_redacted: { message: 'consulta snapshot' },
    });
  });

  it('Nome da capacidade é preservado no snapshot da execução', async () => {
    const id = newId();
    await tenantDb(s.empresaA.id, async (tx) => {
      await tx.insert(executions).values({
        id,
        tenantId: s.empresaA.id,
        appId: s.rcafacil.id,
        capabilityId: s.capability.id,
        capabilityCode: 'email.historica',
        idempotencyKey: 'consulta-capacidade-historica',
        status: 'completed',
        requestHash: 'hash-teste',
        traceId: 'trace-capacidade-historica',
      });
    });

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/executions/${id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().capability).toBe('email.historica');
  });

  it('Código de erro desconhecido na execução falha fechado', async () => {
    const id = newId();
    await tenantDb(s.empresaA.id, async (tx) => {
      await tx.insert(executions).values({
        id,
        tenantId: s.empresaA.id,
        appId: s.rcafacil.id,
        capabilityId: s.capability.id,
        idempotencyKey: 'consulta-erro-desconhecido',
        status: 'failed',
        requestHash: 'hash-teste',
        traceId: 'trace-erro-desconhecido-execucao',
        errorCode: 'erro-inventado-pelo-fornecedor',
      });
    });

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/executions/${id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().error.code).toBe('INTERNAL_ERROR');
  });

  it('Tenant A não consulta execução do Tenant B', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/executions/${s.empresaB.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(404);
  });

  it('Forma legada com operação inexistente é negada', async () => {
    const res = await execute({
      service_id: 'email',
      operation_id: 'inexistente',
      parameters: { message: 'legado invalido' },
    }, token, { idempotencyKey: 'demo-0019-legado-inexistente' });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
  });

  it('Mais de uma operação ativa torna a forma canônica ambígua', async () => {
    const [segunda] = await adminDb.insert(connectorOperations).values({
      connectorVersionId: s.versao.id,
      capabilityId: s.capability.id,
      code: 'segunda_operacao',
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      retryPolicy: {},
    }).returning();

    let res: Awaited<ReturnType<typeof execute>>;
    try {
      res = await execute(
        { capability: 'email.send', parameters: { message: 'ambigua' } },
        token, { idempotencyKey: 'demo-0020-operacao-ambigua' },
      );
    } finally {
      await adminDb.delete(connectorOperations)
        .where(eq(connectorOperations.id, segunda!.id));
    }

    expect(res!.statusCode).toBe(403);
    expect(res!.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
  });

  it('Forma legada service_id + operation_id é aceita por uma versão', async () => {
    const res = await execute({
      service_id: 'email',
      operation_id: 'echo',
      parameters: { message: 'legado' },
    }, token, { idempotencyKey: 'demo-0011-legado' });
    expect(res.statusCode).toBe(200);
    expect(res.json().capability).toBe('email.send');
  });

  it('Catálogo excluído e plano inativo não resolvem a capacidade', async () => {
    const [plano] = await adminDb.select().from(plans).limit(1);
    expect(plano).toBeDefined();
    await adminDb.update(plans)
      .set({ status: 'inactive' })
      .where(eq(plans.id, plano!.id));

    let semPlano: Awaited<ReturnType<typeof execute>>;
    try {
      semPlano = await execute(
        { capability: 'email.send', parameters: { message: 'plano inativo' } },
        token, { idempotencyKey: 'demo-0017-plano-inativo' },
      );
    } finally {
      await adminDb.update(plans)
        .set({ status: 'active' })
        .where(eq(plans.id, plano!.id));
    }
    expect(semPlano!.statusCode).toBe(403);
    expect(semPlano!.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');

    const [operacao] = await adminDb.select().from(connectorOperations)
      .where(eq(connectorOperations.capabilityId, s.capability.id))
      .limit(1);
    expect(operacao).toBeDefined();
    await adminDb.update(connectorOperations)
      .set({ deletedAt: new Date() })
      .where(eq(connectorOperations.id, operacao!.id));

    let excluida: Awaited<ReturnType<typeof execute>>;
    try {
      excluida = await execute(
        { capability: 'email.send', parameters: { message: 'operacao excluida' } },
        token, { idempotencyKey: 'demo-0018-operacao-excluida' },
      );
    } finally {
      await adminDb.update(connectorOperations)
        .set({ deletedAt: null })
        .where(eq(connectorOperations.id, operacao!.id));
    }
    expect(excluida!.statusCode).toBe(403);
    expect(excluida!.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
  });

  it('Trace-Id inválido no cabeçalho é rejeitado com trace gerado', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/services/execute',
      headers: {
        authorization: `Bearer ${token}`,
        'idempotency-key': 'demo-0015-trace-header-invalido',
        'x-trace-id': 'trace com espaço',
      },
      payload: {
        capability: 'email.send',
        parameters: { message: 'trace' },
        trace_id: 'trace-valido',
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_REQUEST');
    expect(res.json().trace_id).toMatch(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/);
  });

  it('Trace-Id inválido no corpo é rejeitado pelo contrato', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/services/execute',
      headers: {
        authorization: `Bearer ${token}`,
        'idempotency-key': 'demo-0016-trace-corpo-invalido',
      },
      payload: {
        capability: 'email.send',
        parameters: { message: 'trace' },
        trace_id: 'trace with space',
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_REQUEST');
    expect(res.json().error.details).toBeDefined();
  });

  it('requested_at não é aceito no contrato de execução', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/services/execute',
      headers: {
        authorization: `Bearer ${token}`,
        'idempotency-key': 'demo-0023-requested-at-rejeitado',
      },
      payload: {
        capability: 'email.send',
        parameters: { message: 'requested at' },
        requested_at: new Date().toISOString(),
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INVALID_REQUEST');
  });

  it('Vínculo app-tenant suspenso nega na camada 2 sob RLS', async () => {
    const [vinculo] = await adminDb.select().from(appTenants)
      .where(and(
        eq(appTenants.tenantId, s.empresaA.id),
        eq(appTenants.appId, s.rcafacil.id),
      ))
      .limit(1);
    expect(vinculo).toBeDefined();

    await adminDb.update(appTenants)
      .set({ status: 'suspended' })
      .where(eq(appTenants.id, vinculo!.id));

    let res: Awaited<ReturnType<typeof execute>>;
    try {
      res = await execute(
        { capability: 'email.send', parameters: { message: 'app sem vinculo' } },
        token, { idempotencyKey: 'demo-0025-app-tenant-suspenso' },
      );
    } finally {
      await adminDb.update(appTenants)
        .set({ status: 'active' })
        .where(eq(appTenants.id, vinculo!.id));
    }

    expect(res!.statusCode).toBe(403);
    expect(res!.json().error.code).toBe('PDP_DISAGREEMENT');
  });

  it('Contador de quota fora da janela vigente é negado', async () => {
    const [counter] = await adminDb.select().from(quotaCounters)
      .where(and(
        eq(quotaCounters.tenantId, s.empresaA.id),
        eq(quotaCounters.appId, s.rcafacil.id),
        eq(quotaCounters.capabilityId, s.capability.id),
      ))
      .limit(1);
    expect(counter).toBeDefined();

    const inicioAnterior = counter!.windowStart;
    const fimAnterior = counter!.windowEnd;
    await adminDb.update(quotaCounters)
      .set({
        windowStart: new Date('2020-01-01T00:00:00Z'),
        windowEnd: new Date('2020-02-01T00:00:00Z'),
      })
      .where(eq(quotaCounters.id, counter!.id));

    let res: Awaited<ReturnType<typeof execute>>;
    try {
      res = await execute(
        { capability: 'email.send', parameters: { message: 'quota antiga' } },
        token, { idempotencyKey: 'demo-0014-quota-antiga' },
      );
    } finally {
      await adminDb.update(quotaCounters)
        .set({ windowStart: inicioAnterior, windowEnd: fimAnterior })
        .where(eq(quotaCounters.id, counter!.id));
    }

    expect(res!.statusCode).toBe(403);
    expect(res!.json().error.code).toBe('PDP_DISAGREEMENT');
  });

  it('Rate limit bloqueia após excesso de tentativas de token', async () => {
    const payload = {
      grant_type: 'client_credentials',
      client_id: 'rate-limit-test',
      client_secret: 'errado',
    };
    for (let i = 0; i < 10; i++) {
      const res = await app.inject({
        method: 'POST', url: '/api/v1/auth/token', payload,
      });
      expect(res.statusCode).toBe(401);
    }

    const bloqueado = await app.inject({
      method: 'POST', url: '/api/v1/auth/token', payload,
    });
    expect(bloqueado.statusCode).toBe(429);
    expect(bloqueado.json().error.code).toBe('RATE_LIMITED');
  });
});

describe('Publicador do outbox', () => {
  it('Entrega o evento e registra published com uma tentativa', async () => {
    const [evento] = await adminDb.insert(outboxEvents).values({
      tenantId: s.empresaA.id,
      aggregateType: 'execution',
      aggregateId: s.empresaA.id,
      eventType: 'execution.completed',
      payload: { trace_id: 'outbox-publicado' },
    }).returning();

    const publicar = vi.fn(async () => {});
    await publicarPendentes({ publicar });

    const [linha] = await adminDb.select().from(outboxEvents)
      .where(eq(outboxEvents.id, evento.id));
    expect(publicar).toHaveBeenCalled();
    expect(linha.status).toBe('published');
    expect(linha.attempts).toBe(1);
    expect(linha.publishedAt).not.toBeNull();
  });

  it('Falha recua com backoff e esgota em dead', async () => {
    const [evento] = await adminDb.insert(outboxEvents).values({
      tenantId: s.empresaA.id,
      aggregateType: 'execution',
      aggregateId: s.empresaA.id,
      eventType: 'execution.failed',
      payload: { trace_id: 'outbox-falho' },
    }).returning();

    const publicar = vi.fn(async () => {
      throw new Error('falha de rede sem detalhe');
    });
    const inicio = Date.now();

    await publicarPendentes({ publicar }, new Date(inicio));
    let [linha] = await adminDb.select().from(outboxEvents)
      .where(eq(outboxEvents.id, evento.id));
    expect(linha.status).toBe('failed');
    expect(linha.attempts).toBe(1);
    expect(linha.nextAttemptAt).not.toBeNull();

    for (let i = 1; i <= 4; i++) {
      await publicarPendentes({ publicar }, new Date(inicio + i * 60_000));
    }

    [linha] = await adminDb.select().from(outboxEvents)
      .where(eq(outboxEvents.id, evento.id));
    expect(linha.status).toBe('dead');
    expect(linha.attempts).toBe(5);
    expect(linha.nextAttemptAt).toBeNull();
  });
});
