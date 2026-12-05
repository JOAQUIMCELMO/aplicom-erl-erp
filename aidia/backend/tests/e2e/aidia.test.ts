import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import {
  appCapabilities, appCredentials, appTenants, apps, capabilities, executions,
  quotaCounters, servicePermissions,
} from '../../../../aplicom-core/src/db/schema.js';
import { emitirToken } from '../../../../aplicom-core/src/modules/auth/token.service.js';
import { hashSenha } from '../../../../aplicom-core/src/modules/auth/password.service.js';
import { janelaAtual } from '../../../../aplicom-core/src/modules/metering/quota.service.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { limparCacheToken } from '../../src/core/client.js';
import { fecharBanco, withTenant } from '../../src/db/client.js';
import {
  emailOutbox, guardEvents, taskPolicies, tenantLimits, usage,
} from '../../src/db/schema.js';
import { app as aidiaApp } from '../../src/server/app.js';
import { atualizarFinops, limparEventosGuard, resetAidiaDb } from '../helpers/db.js';

type Seed = Awaited<ReturnType<typeof seedFase1>>;

let s: Seed;
let tokenA: string;
let tokenB: string;
let tenantA: string;
let tenantB: string;

const PREFIXO = '/api/v1/aidia';

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

function post(url: string, payload: unknown, token = tokenA) {
  return aidiaApp.inject({ method: 'POST', url, headers: auth(token), payload });
}

function get(url: string, token = tokenA) {
  return aidiaApp.inject({ method: 'GET', url, headers: auth(token) });
}

async function garantirAcessoNoCore() {
  const [app] = await adminDb.insert(apps).values({
    code: 'APLICOM_AIDIA', name: 'AIDIA',
  }).returning();

  await adminDb.insert(appTenants).values([
    { appId: app!.id, tenantId: tenantA, enabledBy: app!.id },
    { appId: app!.id, tenantId: tenantB, enabledBy: app!.id },
  ]);

  await adminDb.insert(appCredentials).values({
    id: uuidv7(), appId: app!.id, tenantId: tenantA,
    clientId: 'aidia.empresa-a', secretHash: await hashSenha('segredo-teste'),
  });

  const [capacidade] = await adminDb.select().from(capabilities)
    .where(eq(capabilities.code, 'email.send')).limit(1);
  if (!capacidade) throw new Error('Capacidade email.send ausente no seed do Core.');

  await adminDb.insert(servicePermissions).values({
    id: uuidv7(), tenantId: tenantA, appId: app!.id,
    capabilityId: capacidade.id, grantedBy: app!.id,
  });
  await adminDb.insert(appCapabilities).values({
    id: uuidv7(), appId: app!.id, capabilityId: capacidade.id,
  }).onConflictDoNothing();

  const { inicio, fim } = janelaAtual();
  await adminDb.insert(quotaCounters).values({
    id: uuidv7(), tenantId: tenantA, appId: app!.id,
    capabilityId: capacidade.id, windowStart: inicio, windowEnd: fim,
    used: 0, limitOverride: 1000,
  }).onConflictDoNothing();
}

async function contarExecucoes(): Promise<number> {
  const linhas = await adminDb.select({ id: executions.id }).from(executions);
  return linhas.length;
}

async function criarPlano(
  codigo: string,
  requestLimit: number,
  token = tokenA,
  tokenLimit = 1_000_000,
) {
  const resposta = await post(`${PREFIXO}/planos`, {
    code: codigo,
    name: `Plano ${codigo}`,
    description: 'Plano de teste da AIDIA',
    request_limit: requestLimit,
    token_limit: tokenLimit,
    price_cents: 4_900,
    billing_period: 'mensal',
  }, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; code: string };
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();
  tenantA = s.empresaA.id;
  tenantB = s.empresaB.id;
  await garantirAcessoNoCore();

  tokenA = emitirToken({
    subjectType: 'user', subjectId: s.usuario.id,
    appId: 'APLICOM_AIDIA', tenantId: tenantA, scope: 'full',
  });
  tokenB = emitirToken({
    subjectType: 'user', subjectId: uuidv7(),
    appId: 'APLICOM_AIDIA', tenantId: tenantB, scope: 'full',
  });

  await coreApp.listen({ host: '127.0.0.1', port: 55_470 });
  await aidiaApp.listen({ host: '127.0.0.1', port: 3011 });
  await resetAidiaDb();
  limparCacheToken();
});

/** O teto é configurado por um caso; nunca deve vazar para os seguintes. */
afterEach(async () => {
  await withTenant(tenantA, (tx) => tx.delete(tenantLimits));
});

afterAll(async () => {
  await aidiaApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('APLICOM AIDIA — fatia vertical com Core real', () => {
  it('expõe health e rejeita token de outra finalidade', async () => {
    const health = await aidiaApp.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'APLICOM AIDIA' });

    const semToken = await aidiaApp.inject({ method: 'GET', url: `${PREFIXO}/planos` });
    expect(semToken.statusCode).toBe(401);

    const maquina = await coreApp.inject({
      method: 'POST', url: '/api/v1/auth/token',
      payload: {
        grant_type: 'client_credentials',
        client_id: 'aidia.empresa-a', client_secret: 'segredo-teste',
      },
    });
    expect(maquina.statusCode).toBe(200);
    const comMaquina = await get(`${PREFIXO}/planos`, maquina.json().access_token);
    expect(comMaquina.statusCode).toBe(401);
  });

  it('bloqueia capacidades a homologar antes do corpo, sem Core e sem estado', async () => {
    const antes = await contarExecucoes();
    const usoAntes = await withTenant(tenantA, (tx) =>
      tx.query.usage.findMany());

    for (const codigo of ['ai.completion', 'embedding.create', 'payment.charge']) {
      const resposta = await aidiaApp.inject({
        method: 'POST',
        url: `${PREFIXO}/capacidades/${codigo}/executar`,
        headers: auth(tokenA),
        payload: { valor: 'corpo inválido que nunca deve ser validado' },
      });
      expect(resposta.statusCode).toBe(403);
      expect(resposta.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
      expect(resposta.json().error.details).toMatchObject({ capability: codigo });
    }

    expect(await contarExecucoes()).toBe(antes);
    const usoDepois = await withTenant(tenantA, (tx) =>
      tx.query.usage.findMany());
    expect(usoDepois).toHaveLength(usoAntes.length);

    const desconhecida = await post(`${PREFIXO}/capacidades/outro.servico/executar`, {});
    expect(desconhecida.statusCode).toBe(404);
  });

  it('publica planos, não publica modelos e registra assinatura no tenant', async () => {
    const plano = await criarPlano('BASICO-TESTE', 3);
    const duplicado = await post(`${PREFIXO}/planos`, {
      code: plano.code, name: 'Duplicado', request_limit: 1, token_limit: 1,
      price_cents: 0, billing_period: 'mensal',
    });
    expect(duplicado.statusCode).toBe(409);
    expect(duplicado.json().error.code).toBe('CODE_CONFLICT');

    const modelos = await get(`${PREFIXO}/modelos`);
    expect(modelos.json()).toMatchObject({
      modelos: [], situacao: 'sem_modelo_homologado',
    });

    const assinatura = await post(`${PREFIXO}/assinatura`, {
      plano_id: plano.id, efeito_imediato: true,
    });
    expect(assinatura.statusCode).toBe(200);
    expect(assinatura.json()).toMatchObject({
      status: 'ativa', planId: plano.id, pendingPlanId: null,
    });

    const consulta = await get(`${PREFIXO}/assinatura`);
    expect(consulta.json()).toMatchObject({ planId: plano.id });
  });

  it('isolada por tenant e rejeita divergência de tenant no corpo', async () => {
    const planosB = await get(`${PREFIXO}/planos`, tokenB);
    expect(planosB.json()).toEqual([]);
    const assinaturaB = await get(`${PREFIXO}/assinatura`, tokenB);
    expect(assinaturaB.json()).toBeNull();

    const divergente = await aidiaApp.inject({
      method: 'POST',
      url: `${PREFIXO}/assinatura/pausar`,
      headers: auth(tokenA),
      payload: { tenant_id: tenantB },
    });
    expect(divergente.statusCode).toBe(403);
    expect(divergente.json().error.code).toBe('TENANT_MISMATCH');
  });

  it('registra metadado de workflow, aplica guard e expõe o painel semanal', async () => {
    const planoGuard = await criarPlano('GUARD-TESTE', 20);
    const assinatura = await post(`${PREFIXO}/assinatura`, {
      plano_id: planoGuard.id, efeito_imediato: true,
    });
    expect(assinatura.statusCode).toBe(200);
    const projetoGuard = uuidv7();
    const cota = await post(`${PREFIXO}/cotas`, {
      subscription_id: assinatura.json().id,
      project_id: projetoGuard,
      request_limit: 10,
      token_limit: 1_000_000,
    });
    expect(cota.statusCode).toBe(201);

    const metadado = {
      project_id: projetoGuard,
      workflow_ref: 'wf-erly-teste',
      origin_app_code: 'ERLY',
      task_type: 'erly_intent_router',
      budget_mode: 'economy',
    };
    const guard = await post(`${PREFIXO}/guard`, {
      ...metadado, capability: 'email.send',
    });
    expect(guard.statusCode).toBe(200);
    expect(guard.json()).toMatchObject({
      permitido: true,
      workflowRef: 'wf-erly-teste',
      originAppCode: 'ERLY',
      budgetMode: 'economy',
      limiteAvisoPct: 70,
      degradacaoPermitida: true,
    });

    const base = {
      project_id: projetoGuard,
      recipient: 'usuario@empresa-a.com',
      subject: 'Aviso FinOps',
      message: 'Fluxo de teste do guard.',
      ...metadado,
    };
    const primeiro = await post(`${PREFIXO}/avisos`, {
      ...base, idempotency_key: `wf-1-${uuidv7()}`,
    });
    const segundo = await post(`${PREFIXO}/avisos`, {
      ...base, idempotency_key: `wf-2-${uuidv7()}`,
    });
    expect(primeiro.statusCode).toBe(200);
    expect(segundo.statusCode).toBe(200);
    expect(primeiro.json()).toMatchObject({
      workflowRef: 'wf-erly-teste', originAppCode: 'ERLY',
      taskType: 'erly_intent_router', attempt: 0,
    });

    const terceiro = await post(`${PREFIXO}/guard`, {
      ...metadado, capability: 'email.send',
    });
    expect(terceiro.statusCode).toBe(429);
    expect(terceiro.json().error).toMatchObject({
      code: 'QUOTA_EXCEEDED', details: { motivo: 'BLOCKED_LOOP' },
    });

    const eventos = await withTenant(tenantA, (tx) => tx.select().from(guardEvents)
      .where(eq(guardEvents.workflowRef, 'wf-erly-teste')));
    expect(eventos).toHaveLength(1);
    expect(eventos[0]?.reason).toBe('BLOCKED_LOOP');

    const registros = await withTenant(tenantA, (tx) => tx.select().from(usage)
      .where(eq(usage.workflowRef, 'wf-erly-teste')));
    expect(registros).toHaveLength(2);
    expect(registros[0]).toMatchObject({
      originAppCode: 'ERLY', attempt: 0, codigoControle: 'OBDC',
    });

    await atualizarFinops();
    const painel = await get(`${PREFIXO}/finops/semanal`);
    expect(painel.statusCode).toBe(200);
    expect(painel.json()).toMatchObject({ periodo: 'ultimos_7_dias' });
    const item = (painel.json() as {
      itens: Array<{ appCode: string; taskType: string; blockedCount: number }>;
    }).itens.find((linha) => linha.appCode === 'ERLY');
    expect(item).toMatchObject({
      appCode: 'ERLY', taskType: 'erly_intent_router', blockedCount: 1,
    });

    // Esta suíte compartilha estado entre testes: remove só os dados deste caso.
    await limparEventosGuard('wf-erly-teste');
  });

  it('A7 aplica política por task_type, detecta erro repetido e fecha o adaptador OpenAI', async () => {
    const planoA7 = await criarPlano('A7-TESTE', 50, tokenA, 5_000_000);
    const novaAssinatura = await post(`${PREFIXO}/assinatura`, {
      plano_id: planoA7.id, efeito_imediato: true,
    });
    expect(novaAssinatura.statusCode).toBe(200);
    const assinatura = novaAssinatura.json() as { id: string };
    const projeto = uuidv7();
    const cota = await post(`${PREFIXO}/cotas`, {
      subscription_id: assinatura.id,
      project_id: projeto,
      request_limit: 15,
      token_limit: 500_000,
    });
    expect(cota.statusCode).toBe(201);

    const politica = await aidiaApp.inject({
      method: 'PUT', url: `${PREFIXO}/politicas`,
      headers: auth(tokenA),
      payload: {
        tenant_id: tenantA,
        app_code: 'ERLY',
        task_type: 'opencode_code_edit',
        max_steps: 3,
        max_cost_cents: 500,
        alert_pct: 80,
      },
    });
    expect(politica.statusCode).toBe(200);
    expect(politica.json()).toMatchObject({
      appCode: 'ERLY', taskType: 'opencode_code_edit', maxSteps: 3,
    });

    const base = {
      project_id: projeto,
      workflow_ref: 'wf-a7-politica',
      origin_app_code: 'ERLY',
      task_type: 'opencode_code_edit',
      recipient: 'dev@empresa-a.com',
      subject: 'Política A7',
      message: 'Passo de engenharia.',
    };
    const guardInicial = await post(`${PREFIXO}/guard`, {
      ...base, capability: 'email.send',
    });
    expect(guardInicial.statusCode).toBe(200);
    expect(guardInicial.json()).toMatchObject({
      limitePassosWorkflow: 3, origemLimite: 'tabela',
    });

    for (const indice of [1, 2, 3]) {
      const resposta = await post(`${PREFIXO}/avisos`, {
        ...base, idempotency_key: `a7-passo-${indice}-${uuidv7()}`,
      });
      expect(resposta.statusCode).toBe(200);
    }
    const guardBloqueado = await post(`${PREFIXO}/guard`, {
      ...base, capability: 'email.send',
    });
    expect(guardBloqueado.statusCode).toBe(429);
    expect(guardBloqueado.json().error).toMatchObject({
      code: 'QUOTA_EXCEEDED',
      details: { motivo: 'BLOCKED_LOOP', tipo: 'LIMITE_WORKFLOW', limitePassos: 3 },
    });

    const erroBase = {
      ...base,
      workflow_ref: 'wf-a7-erro',
      primary_error_code: 'TS2322',
    };
    const primeiroErro = await post(`${PREFIXO}/avisos`, {
      ...erroBase, idempotency_key: `a7-erro-1-${uuidv7()}`,
    });
    expect(primeiroErro.statusCode).toBe(200);
    const segundoErro = await post(`${PREFIXO}/avisos`, {
      ...erroBase, idempotency_key: `a7-erro-2-${uuidv7()}`,
    });
    expect(segundoErro.statusCode).toBe(429);
    expect(segundoErro.json().error.details).toMatchObject({ tipo: 'ERRO_REPETIDO' });

    const erroRepetido = await post(`${PREFIXO}/guard`, {
      ...erroBase, capability: 'email.send',
    });
    expect(erroRepetido.statusCode).toBe(429);
    expect(erroRepetido.json().error).toMatchObject({
      code: 'QUOTA_EXCEEDED',
      details: { motivo: 'BLOCKED_LOOP', tipo: 'ERRO_REPETIDO', primaryErrorCode: 'TS2322' },
    });

    const adaptador = await aidiaApp.inject({
      method: 'POST', url: `${PREFIXO}/openai/chat/completions`,
      headers: {
        ...auth(tokenA),
        'x-aidia-project-id': projeto,
        'x-session-id': 'sessao-a7',
      },
      payload: {
        model: 'aidia-fast-agent',
        messages: [{ role: 'user', content: 'Explique este trecho' }],
      },
    });
    expect(adaptador.statusCode).toBe(403);
    expect(adaptador.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');

    const streaming = await aidiaApp.inject({
      method: 'POST', url: `${PREFIXO}/openai/chat/completions`,
      headers: { ...auth(tokenA), 'x-aidia-project-id': projeto },
      payload: {
        model: 'aidia-auto-code',
        messages: [{ role: 'user', content: 'oi' }],
        stream: true,
      },
    });
    expect(streaming.statusCode).toBe(400);
    expect(streaming.json().error.code).toBe('INVALID_REQUEST');

    await limparEventosGuard('wf-a7-politica');
    await limparEventosGuard('wf-a7-erro');
    await withTenant(tenantA, (tx) => tx.delete(taskPolicies).where(and(
      eq(taskPolicies.appCode, 'ERLY'),
      eq(taskPolicies.taskType, 'opencode_code_edit'),
    )));
  });

  it('publica os cinco protocolos e OBDC bloqueia desvio de identidade antes de qualquer efeito', async () => {
    const resposta = await get(`${PREFIXO}/protocolos`);
    expect(resposta.statusCode).toBe(200);
    const corpo = resposta.json() as {
      primario: string;
      ativacao: { modo: string; ativacaoEspontanea: boolean; confirmacaoParaGravacao: boolean };
      protocolos: { codigo: string; ordem: number; funcao: string; mecanismo: string }[];
    };
    expect(corpo.primario).toBe('OBDC');
    expect(corpo.ativacao).toMatchObject({
      modo: 'STANDBY_FIRST',
      ativacaoEspontanea: false,
      confirmacaoParaGravacao: true,
    });
    expect(corpo.protocolos.map((p) => p.codigo)).toEqual([
      'OBDC', 'IIII', 'PPPP', 'OODA', 'EEEE',
    ]);
    expect(corpo.protocolos).toHaveLength(5);
    expect(corpo.protocolos[0].funcao).toContain('submissão');

    const semToken = await aidiaApp.inject({ method: 'GET', url: `${PREFIXO}/protocolos` });
    expect(semToken.statusCode).toBe(401);

    const outroTenant = await get(`${PREFIXO}/protocolos`, tokenB);
    expect(outroTenant.statusCode).toBe(200);
    expect(outroTenant.json()).toEqual(corpo);

    const execucoesAntes = await contarExecucoes();
    const desvio = await aidiaApp.inject({
      method: 'POST', url: `${PREFIXO}/openai/chat/completions`,
      headers: {
        ...auth(tokenA),
        'x-aidia-project-id': uuidv7(),
        'x-aidia-tenant-id': tenantB,
      },
      payload: {
        model: 'aidia-fast-agent',
        messages: [{ role: 'user', content: ' Explique este trecho ' }],
      },
    });
    expect(desvio.statusCode).toBe(400);
    expect(desvio.json().error).toMatchObject({
      code: 'INVALID_REQUEST',
      details: { protocolo: 'OBDC', desvio: 'cabecalho_proibido', cabecalho: 'x-aidia-tenant-id' },
    });
    expect(await contarExecucoes()).toBe(execucoesAntes);
  });

  it('A4/A5/A6 avalia qualidade, aplica teto mensal e preserva custo ausente', async () => {
    const plano = await criarPlano('A456-TESTE', 50, tokenA, 5_000_000);
    const novaAssinatura = await post(`${PREFIXO}/assinatura`, {
      plano_id: plano.id, efeito_imediato: true,
    });
    expect(novaAssinatura.statusCode).toBe(200);
    const assinatura = novaAssinatura.json() as { id: string };
    const projeto = uuidv7();
    const cota = await post(`${PREFIXO}/cotas`, {
      subscription_id: assinatura.id,
      project_id: projeto,
      request_limit: 20,
      token_limit: 500_000,
    });
    expect(cota.statusCode).toBe(201);

    const limite = await aidiaApp.inject({
      method: 'PUT', url: `${PREFIXO}/limites`, headers: auth(tokenA),
      payload: {
        tenant_id: tenantA,
        monthly_budget_cents: 100,
        alert_pct: 50,
        on_limit_action: 'block',
      },
    });
    expect(limite.statusCode).toBe(200);
    expect(limite.json()).toMatchObject({
      monthlyBudgetCents: 100, alertPct: 50, onLimitAction: 'block',
    });

    const wf = 'wf-a456-teto';
    await withTenant(tenantA, (tx) => tx.insert(usage).values([
      {
        id: uuidv7(), tenantId: tenantA, projectId: projeto, subscriptionId: assinatura.id,
        capability: 'ai.completion', executionId: uuidv7(), traceId: 'tr-a456-1',
        idempotencyKey: `a456-custo-${uuidv7()}`, tokens: 10,
        costInternalCents: 120, chargeAllocatedCents: null,
        workflowRef: wf, originAppCode: 'OPENCODE', taskType: 'opencode_code_edit',
        attempt: 0, primaryErrorCode: null, latencyMs: 120, qualityScore: 88,
      },
      {
        id: uuidv7(), tenantId: tenantA, projectId: projeto, subscriptionId: assinatura.id,
        capability: 'ai.completion', executionId: uuidv7(), traceId: 'tr-a456-2',
        idempotencyKey: `a456-sem-custo-${uuidv7()}`, tokens: 10,
        costInternalCents: null, chargeAllocatedCents: null,
        workflowRef: wf, originAppCode: 'OPENCODE', taskType: 'opencode_code_edit',
        attempt: 1, primaryErrorCode: 'TS2322', latencyMs: null, qualityScore: null,
      },
    ]));

    const periodo = {
      de: new Date(Date.now() - 86_400_000).toISOString(),
      ate: new Date(Date.now() + 3_600_000).toISOString(),
    };
    const query = `de=${encodeURIComponent(periodo.de)}&ate=${encodeURIComponent(periodo.ate)}`;

    const evals = await get(`${PREFIXO}/evals?${query}`);
    expect(evals.statusCode).toBe(200);
    const item = (evals.json() as {
      itens: Array<{
        appCode: string; taskType: string; totalRequests: number; totalErros: number;
        totalRetries: number; latenciaP95Ms: number | null; qualidadeMedia: number | null;
        amostrasQualidade: number; situacao: string;
      }>;
      execucoes: Array<{ qualityScore: number | null; falha: boolean }>;
    }).itens.find((linha) => linha.appCode === 'OPENCODE'
      && linha.taskType === 'opencode_code_edit');
    expect(item).toMatchObject({
      totalRequests: 2, totalErros: 1, totalRetries: 1,
      latenciaP95Ms: 120, qualidadeMedia: 88, amostrasQualidade: 1, situacao: 'estavel',
    });
    const execucoes = (evals.json() as {
      execucoes: Array<{ qualityScore: number | null; falha: boolean }>;
    }).execucoes.filter((linha) => linha.falha);
    expect(execucoes[0]?.qualityScore).toBeNull();

    const relatorio = await get(`${PREFIXO}/consumo?${query}`);
    expect(relatorio.statusCode).toBe(200);
    expect((relatorio.json() as {
      totals: { custoInternoCentavos: number | null; cobrancaAlocadaCentavos: number | null };
    }).totals).toMatchObject({
      custoInternoCentavos: 120, cobrancaAlocadaCentavos: null,
    });

    const situacao = await get(`${PREFIXO}/limites`);
    expect(situacao.statusCode).toBe(200);
    expect((situacao.json() as {
      situacao: { atingido: boolean; aviso: boolean; degradar: boolean; custoInformado: boolean };
    }).situacao).toMatchObject({
      atingido: true, aviso: true, degradar: false, custoInformado: true,
    });

    const bloqueado = await post(`${PREFIXO}/guard`, {
      project_id: projeto, capability: 'email.send',
      origin_app_code: 'OPENCODE', task_type: 'opencode_code_edit',
    });
    expect(bloqueado.statusCode).toBe(429);
    expect(bloqueado.json().error.details).toMatchObject({
      motivo: 'TETO_TENANT', tipo: 'TETO_MENSAL',
    });

    const degrado = await aidiaApp.inject({
      method: 'PUT', url: `${PREFIXO}/limites`, headers: auth(tokenA),
      payload: {
        tenant_id: tenantA,
        monthly_budget_cents: 100,
        alert_pct: 50,
        on_limit_action: 'degrade_to_economy',
      },
    });
    expect(degrado.statusCode).toBe(200);
    const guard = await post(`${PREFIXO}/guard`, {
      project_id: projeto, capability: 'email.send',
      origin_app_code: 'OPENCODE', task_type: 'opencode_code_edit',
    });
    expect(guard.statusCode).toBe(200);
    expect(guard.json()).toMatchObject({
      budgetMode: 'economy', avisoOrcamento: true, degradacaoPermitida: true,
    });
    expect((guard.json() as {
      tetoTenant: { degradar: boolean; custoMtdCentavos: number | null };
    }).tetoTenant).toMatchObject({ degradar: true, custoMtdCentavos: 120 });

    const outroTenant = await get(`${PREFIXO}/limites`, tokenB);
    expect(outroTenant.statusCode).toBe(200);
    expect((outroTenant.json() as { limite: unknown }).limite).toBeNull();

    await limparEventosGuard(wf);
    await withTenant(tenantA, (tx) => tx.delete(tenantLimits)
      .where(eq(tenantLimits.tenantId, tenantA)));
  });

  it('rateia cota por projeto, bloqueia excesso e preserva idempotência', async () => {
    const assinatura = (await get(`${PREFIXO}/assinatura`)).json() as { id: string };
    const projetoA = uuidv7();
    const projetoB = uuidv7();

    const rateio = await post(`${PREFIXO}/cotas/ratear`, {
      subscription_id: assinatura.id,
      project_ids: [projetoA, projetoB],
    });
    expect(rateio.statusCode).toBe(200);
    expect(rateio.json()).toHaveLength(2);

    const invalida = await post(`${PREFIXO}/cotas`, {
      subscription_id: assinatura.id,
      project_id: projetoA,
      request_limit: 999,
      token_limit: 1,
    });
    expect(invalida.statusCode).toBe(400);
    expect(invalida.json().error.code).toBe('PLANO_INCOMPATIVEL');

    const chave = `aviso-idempotente-${uuidv7()}`;
    const corpo = {
      project_id: projetoA,
      recipient: 'usuario@empresa-a.com',
      subject: 'Aviso AIDIA',
      message: 'Plano contratado com sucesso.',
      idempotency_key: chave,
    };
    const primeiro = await post(`${PREFIXO}/avisos`, corpo);
    expect(primeiro.statusCode).toBe(200);
    expect(primeiro.json()).toMatchObject({
      reaproveitado: false, capability: 'email.send',
    });
    const executionId = (primeiro.json() as { executionId: string }).executionId;

    const eventos = await withTenant(tenantA, (tx) => tx.select().from(emailOutbox)
      .where(eq(emailOutbox.idempotencyKey, chave)));
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toEqual(expect.objectContaining({
      status: 'publicado', executionId,
    }));

    const repetido = await post(`${PREFIXO}/avisos`, corpo);
    expect(repetido.statusCode).toBe(200);
    expect(repetido.json()).toMatchObject({ reaproveitado: true, executionId });

    const esgotar = await post(`${PREFIXO}/cotas`, {
      subscription_id: assinatura.id,
      project_id: projetoA,
      request_limit: 1,
      token_limit: 1,
    });
    expect(esgotar.statusCode).toBe(201);
    const bloqueado = await post(`${PREFIXO}/avisos`, {
      ...corpo, idempotency_key: `outra-chave-${uuidv7()}`,
    });
    expect(bloqueado.statusCode).toBe(429);
    expect(bloqueado.json().error.code).toBe('QUOTA_EXCEEDED');

    const relatorio = await get(`${PREFIXO}/consumo?de=2020-01-01T00:00:00.000Z&ate=2035-01-01T00:00:00.000Z`);
    expect(relatorio.statusCode).toBe(200);
    expect(relatorio.json().totals).toMatchObject({
      requisicoes: 1, custoInternoCentavos: null, cobrancaAlocadaCentavos: null,
    });
  });

  it('aplica upgrade imediato e mantém downgrade pendente até o ciclo', async () => {
    const planoAtual = (await get(`${PREFIXO}/assinatura`)).json() as {
      id: string; planId: string;
    };
    const superior = await criarPlano('SUPERIOR-TESTE', 10);
    const inferior = await criarPlano('INFERIOR-TESTE', 2);

    const upgrade = await post(`${PREFIXO}/assinatura`, {
      plano_id: superior.id, efeito_imediato: true,
    });
    expect(upgrade.json()).toMatchObject({ planId: superior.id, pendingPlanId: null });

    const downgrade = await post(`${PREFIXO}/assinatura`, {
      plano_id: inferior.id, efeito_imediato: false,
    });
    expect(downgrade.json()).toMatchObject({
      planId: superior.id, pendingPlanId: inferior.id,
    });
    expect(downgrade.json().effectiveChangeAt).not.toBeNull();

    const pausada = await post(`${PREFIXO}/assinatura/pausar`, {});
    expect(pausada.json().status).toBe('pausada');
    const cancelada = await post(`${PREFIXO}/assinatura/cancelar`, {});
    expect(cancelada.json().status).toBe('cancelada');

    const consulta = await adminDb.select({ id: apps.id }).from(apps)
      .where(and(eq(apps.code, 'APLICOM_AIDIA'))).limit(1);
    expect(consulta).toHaveLength(1);
    expect(planoAtual.id).toBeTruthy();
  });
});
