import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { executions } from '../../../../aplicom-core/src/db/schema.js';
import { emitirToken } from '../../../../aplicom-core/src/modules/auth/token.service.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { limparCacheToken } from '../../src/core/client.js';
import { fecharBanco, withTenant } from '../../src/db/client.js';
import {
  approvals, closingExceptions, emailOutbox, expenseEvents, notifications,
} from '../../src/db/schema.js';
import { app as prestoApp } from '../../src/server/app.js';
import { resetClassixPrestoDb } from '../helpers/db.js';

let s: Awaited<ReturnType<typeof seedFase1>>;
let tokenA: string;
let tokenB: string;
let tenantA: string;
let tenantB: string;

const PREFIXO = '/api/v1/classixpresto';

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

async function todasExecucoes() {
  return adminDb.select().from(executions);
}

function execucoesEmail() {
  return todasExecucoes().then((lista) => lista.filter(
    (item) => item.capabilityCode === 'email.send',
  ));
}

/** Nenhuma capacidade a homologar pode aparecer na tabela de execuções. */
async function execucoesNaoHomologadas() {
  const todas = await todasExecucoes();
  return todas.filter((execucao) => {
    const codigo = execucao.capabilityCode ?? '';
    return codigo.startsWith('fiscal.')
      || codigo.startsWith('payment.')
      || codigo.includes('document_process')
      || codigo.includes('refund');
  });
}

async function criarPolitica(opcoes: {
  category: string;
  costCenter: string;
  maxAutoApproveCents: number;
  firstApprover: string;
  secondApprover: string;
  secondThresholdCents: number;
}) {
  const resposta = await prestoApp.inject({
    method: 'POST',
    url: `${PREFIXO}/policies`,
    headers: auth(tokenA),
    payload: {
      ...opcoes,
      recipientEmail: 'financeiro@empresa-a.com',
    },
  });
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; category: string; costCenter: string };
}

async function criarDespesa(opcoes: {
  description: string;
  amountCents: number;
  category: string;
  costCenter: string;
  receiptKey: string;
  spentAt?: string;
  advanceId?: string;
}) {
  const resposta = await prestoApp.inject({
    method: 'POST',
    url: `${PREFIXO}/expenses`,
    headers: auth(tokenA),
    payload: {
      description: opcoes.description,
      amountCents: opcoes.amountCents,
      currency: 'BRL',
      category: opcoes.category,
      costCenter: opcoes.costCenter,
      spentAt: opcoes.spentAt ?? new Date().toISOString(),
      receiptKey: opcoes.receiptKey,
      ...(opcoes.advanceId ? { advanceId: opcoes.advanceId } : {}),
    },
  });
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as {
    id: string;
    status: string;
    amountCents: number;
    requiredApprover: string | null;
  };
}

function submeter(id: string) {
  return prestoApp.inject({
    method: 'POST',
    url: `${PREFIXO}/expenses/${id}/submit`,
    headers: auth(tokenA),
    payload: { actor: 'colaborador-a' },
  });
}

function decidir(
  id: string,
  acao: 'approve' | 'reject',
  payload: { actor: string; parecer?: string },
) {
  return prestoApp.inject({
    method: 'POST',
    url: `${PREFIXO}/expenses/${id}/${acao}`,
    headers: auth(tokenA),
    payload,
  });
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();
  tenantA = s.empresaA.id;
  tenantB = s.empresaB.id;

  const resposta = await coreApp.inject({
    method: 'POST',
    url: '/api/v1/auth/token',
    payload: {
      grant_type: 'client_credentials',
      client_id: s.classixprestoClientId,
      client_secret: s.classixprestoClientSecret,
    },
  });
  expect(resposta.statusCode).toBe(200);
  tokenA = resposta.json().access_token;

  tokenB = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_CLASSIXPRESTO',
    tenantId: tenantB,
    scope: 'full',
  });

  // O JWKS é buscado por HTTP pelo CLASSIXPRESTO; as demais chamadas usam inject.
  await coreApp.listen({ host: '127.0.0.1', port: 55_453 });
  await resetClassixPrestoDb();
  limparCacheToken();
});

afterAll(async () => {
  await prestoApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('APLICOM CLASSIXPRESTO — fatia vertical com Core real', () => {
  it('expõe health sem token e recusa listagem de despesas sem token', async () => {
    const health = await prestoApp.inject({
      method: 'GET', url: '/health',
    });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'APLICOM_CLASSIXPRESTO' });

    const semToken = await prestoApp.inject({
      method: 'GET', url: `${PREFIXO}/expenses`,
    });
    expect(semToken.statusCode).toBe(401);
    expect(semToken.json().error.code).toBe('UNAUTHORIZED');
    expect(semToken.json().error.message).toBeTruthy();
    expect(typeof semToken.json().trace_id).toBe('string');
  });

  it('aprova automaticamente despesa abaixo da alçada da política', async () => {
    await criarPolitica({
      category: 'transporte',
      costCenter: 'CC-TRANSP',
      maxAutoApproveCents: 50_000,
      firstApprover: 'ana',
      secondApprover: 'bruno',
      secondThresholdCents: 200_000,
    });
    const despesa = await criarDespesa({
      description: 'Passagem de ônibus da equipe',
      amountCents: 12_000,
      category: 'transporte',
      costCenter: 'CC-TRANSP',
      receiptKey: 'recibo-auto-001',
    });
    expect(despesa.status).toBe('draft');
    expect(despesa.requiredApprover).toBeNull();

    const enviada = await submeter(despesa.id);
    expect(enviada.statusCode).toBe(200);
    expect(enviada.json()).toEqual(expect.objectContaining({
      id: despesa.id,
      status: 'approved',
      requiredApprover: null,
    }));

    const aprovacoes = await withTenant(tenantA, (tx) => tx.select()
      .from(approvals)
      .where(and(
        eq(approvals.tenantId, tenantA),
        eq(approvals.expenseId, despesa.id),
      )));
    expect(aprovacoes).toHaveLength(1);
    expect(aprovacoes[0]?.actor).toBe('politica:auto');
    expect(aprovacoes[0]?.decision).toBe('approved');
  });

  it('exige o aprovador correto conforme a alçada e a segunda alçada', async () => {
    await criarPolitica({
      category: 'software',
      costCenter: 'CC-SOFT',
      maxAutoApproveCents: 10_000,
      firstApprover: 'ana',
      secondApprover: 'bruno',
      secondThresholdCents: 50_000,
    });

    const primeira = await criarDespesa({
      description: 'Licença de editor',
      amountCents: 30_000,
      category: 'software',
      costCenter: 'CC-SOFT',
      receiptKey: 'recibo-alcada-001',
    });
    const submetida = await submeter(primeira.id);
    expect(submetida.statusCode).toBe(200);
    expect(submetida.json()).toEqual(expect.objectContaining({
      status: 'pending_approval',
      requiredApprover: 'ana',
    }));

    const errada = await decidir(primeira.id, 'approve', {
      actor: 'carlos', parecer: 'Aprovado por engano',
    });
    expect(errada.statusCode).toBe(400);
    expect(errada.json().error.code).toBe('INVALID_REQUEST');

    const correta = await decidir(primeira.id, 'approve', {
      actor: 'ana', parecer: 'Despesa dentro da alçada.',
    });
    expect(correta.statusCode).toBe(200);
    expect(correta.json()).toEqual(expect.objectContaining({
      id: primeira.id,
      status: 'approved',
      actor: 'ana',
      parecer: 'Despesa dentro da alçada.',
    }));

    const segunda = await criarDespesa({
      description: 'Assinatura anual de plataforma',
      amountCents: 60_000,
      category: 'software',
      costCenter: 'CC-SOFT',
      receiptKey: 'recibo-alcada-002',
    });
    const submetidaSegunda = await submeter(segunda.id);
    expect(submetidaSegunda.json().requiredApprover).toBe('bruno');
    const primeiraNegada = await decidir(segunda.id, 'approve', { actor: 'ana' });
    expect(primeiraNegada.statusCode).toBe(400);
  });

  it('envia email.send na aprovação e na rejeição sem duplicar notificação', async () => {
    await criarPolitica({
      category: 'servicos',
      costCenter: 'CC-SERV',
      maxAutoApproveCents: 1_000,
      firstApprover: 'carla',
      secondApprover: 'daniel',
      secondThresholdCents: 5_000,
    });

    const aprovada = await criarDespesa({
      description: 'Serviço de limpeza',
      amountCents: 2_000,
      category: 'servicos',
      costCenter: 'CC-SERV',
      receiptKey: 'recibo-email-approve',
    });
    await submeter(aprovada.id);

    const antesAprovar = (await execucoesEmail()).length;
    const aprovacao = await decidir(aprovada.id, 'approve', {
      actor: 'carla', parecer: 'De acordo.',
    });
    expect(aprovacao.statusCode).toBe(200);
    const depoisAprovar = await execucoesEmail();
    expect(depoisAprovar).toHaveLength(antesAprovar + 1);
    const chaveAprovar = `classixpresto-${aprovada.id}-approve-carla`;
    const registrosAprovar = await withTenant(tenantA, (tx) => tx.select()
      .from(notifications)
      .where(and(
        eq(notifications.tenantId, tenantA),
        eq(notifications.idempotencyKey, chaveAprovar),
      )));
    expect(registrosAprovar).toHaveLength(1);
    expect(registrosAprovar[0]?.email).toBe('financeiro@empresa-a.com');
    expect(depoisAprovar.some(
      (item) => item.id === registrosAprovar[0]?.executionId,
    )).toBe(true);
    expect(registrosAprovar[0]?.traceId).toBeTruthy();
    expect(registrosAprovar[0]?.connectorVersion).toBeTruthy();
    const eventosAprovar = await withTenant(tenantA, (tx) => tx.select()
      .from(emailOutbox)
      .where(eq(emailOutbox.idempotencyKey, chaveAprovar)));
    expect(eventosAprovar).toHaveLength(1);
    expect(eventosAprovar[0]?.status).toBe('publicado');
    expect(eventosAprovar[0]?.executionId).toBe(registrosAprovar[0]?.executionId);

    const repetida = await decidir(aprovada.id, 'approve', {
      actor: 'carla', parecer: 'Parecer diferente.',
    });
    expect(repetida.statusCode).toBe(200);
    expect(repetida.json()).toEqual(aprovacao.json());
    expect(await execucoesEmail()).toHaveLength(antesAprovar + 1);
    const aprovacoes = await withTenant(tenantA, (tx) => tx.select()
      .from(approvals)
      .where(and(
        eq(approvals.tenantId, tenantA),
        eq(approvals.expenseId, aprovada.id),
        eq(approvals.actor, 'carla'),
      )));
    expect(aprovacoes).toHaveLength(1);

    const rejeitada = await criarDespesa({
      description: 'Serviço sem comprovante',
      amountCents: 2_500,
      category: 'servicos',
      costCenter: 'CC-SERV',
      receiptKey: 'recibo-email-reject',
    });
    await submeter(rejeitada.id);

    const antesRejeitar = (await execucoesEmail()).length;
    const rejeicao = await decidir(rejeitada.id, 'reject', {
      actor: 'carla', parecer: 'Sem comprovante fiscal.',
    });
    expect(rejeicao.statusCode).toBe(200);
    expect(rejeicao.json()).toEqual(expect.objectContaining({
      status: 'rejected', actor: 'carla', parecer: 'Sem comprovante fiscal.',
    }));
    expect(await execucoesEmail()).toHaveLength(antesRejeitar + 1);
    const chaveRejeitar = `classixpresto-${rejeitada.id}-reject-carla`;
    const registrosRejeitar = await withTenant(tenantA, (tx) => tx.select()
      .from(notifications)
      .where(and(
        eq(notifications.tenantId, tenantA),
        eq(notifications.idempotencyKey, chaveRejeitar),
      )));
    expect(registrosRejeitar).toHaveLength(1);
    const eventosRejeitar = await withTenant(tenantA, (tx) => tx.select()
      .from(emailOutbox)
      .where(eq(emailOutbox.idempotencyKey, chaveRejeitar)));
    expect(eventosRejeitar).toHaveLength(1);
    expect(eventosRejeitar[0]?.status).toBe('publicado');

    const repetidaRejeicao = await decidir(rejeitada.id, 'reject', {
      actor: 'carla', parecer: 'Sem comprovante fiscal.',
    });
    expect(repetidaRejeicao.json()).toEqual(rejeicao.json());
    expect(await execucoesEmail()).toHaveLength(antesRejeitar + 1);
  });

  it('nega process-document e reimburse sem validar corpo, chamar Core ou mudar status', async () => {
    await criarPolitica({
      category: 'homologacao',
      costCenter: 'CC-HOMOLOG',
      maxAutoApproveCents: 100_000,
      firstApprover: 'ana',
      secondApprover: 'bruno',
      secondThresholdCents: 200_000,
    });
    const despesa = await criarDespesa({
      description: 'Despesa sem capacidade externa',
      amountCents: 1_000,
      category: 'homologacao',
      costCenter: 'CC-HOMOLOG',
      receiptKey: 'recibo-homologacao-001',
    });
    const execucoesAntes = await todasExecucoes();

    const documento = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/expenses/${despesa.id}/process-document`,
      headers: auth(tokenA),
      // Campos proibidos: a rota deve negar por capacidade, não por schema.
      payload: { fiscalApiKey: 'segredo', bankToken: 'outro-segredo' },
    });
    expect(documento.statusCode).toBe(403);
    expect(documento.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(documento.json().error.message).toContain('homologação');
    expect(documento.json().error.details).toEqual(expect.objectContaining({
      capability: 'fiscal.document_process',
    }));

    const reembolso = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/expenses/${despesa.id}/reimburse`,
      headers: auth(tokenA),
      payload: { bankToken: 'segredo', cardNumber: '4111111111111111' },
    });
    expect(reembolso.statusCode).toBe(403);
    expect(reembolso.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(reembolso.json().error.message).toContain('homologação');
    expect(reembolso.json().error.details).toEqual(expect.objectContaining({
      capability: 'payment.refund',
    }));

    const consulta = await prestoApp.inject({
      method: 'GET',
      url: `${PREFIXO}/expenses/${despesa.id}`,
      headers: auth(tokenA),
    });
    expect(consulta.json().status).toBe('draft');
    expect(await todasExecucoes()).toHaveLength(execucoesAntes.length);
    expect(await execucoesNaoHomologadas()).toEqual([]);
  });

  it('usa adiantamento em despesa aprovada e recusa saldo insuficiente', async () => {
    const adiantamento = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/advances`,
      headers: auth(tokenA),
      payload: {
        collaboratorKey: 'colaborador-adiantado',
        amountCents: 100_000,
        currency: 'BRL',
      },
    });
    expect(adiantamento.statusCode).toBe(201);
    const advanceId = (adiantamento.json() as { id: string }).id;

    await criarPolitica({
      category: 'equipamentos',
      costCenter: 'CC-EQUIP',
      maxAutoApproveCents: 200_000,
      firstApprover: 'ana',
      secondApprover: 'bruno',
      secondThresholdCents: 300_000,
    });

    const primeira = await criarDespesa({
      description: 'Notebook de trabalho',
      amountCents: 40_000,
      category: 'equipamentos',
      costCenter: 'CC-EQUIP',
      receiptKey: 'recibo-adiantamento-001',
      advanceId,
    });
    expect((await submeter(primeira.id)).json().status).toBe('approved');

    const liquidacao = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/expenses/${primeira.id}/settle-advance`,
      headers: auth(tokenA),
      payload: { advanceId, actor: 'ana' },
    });
    expect(liquidacao.statusCode).toBe(200);
    expect(liquidacao.json()).toEqual(expect.objectContaining({
      expenseId: primeira.id,
      advanceId,
      valorCents: 40_000,
      balanceCents: 60_000,
    }));

    const segunda = await criarDespesa({
      description: 'Monitor externo',
      amountCents: 90_000,
      category: 'equipamentos',
      costCenter: 'CC-EQUIP',
      receiptKey: 'recibo-adiantamento-002',
      advanceId,
    });
    expect((await submeter(segunda.id)).json().status).toBe('approved');
    const insuficiente = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/expenses/${segunda.id}/settle-advance`,
      headers: auth(tokenA),
      payload: { advanceId, actor: 'ana' },
    });
    expect(insuficiente.statusCode).toBe(400);
    expect(insuficiente.json().error.code).toBe('SALDO_INSUFICIENTE');

    const saldo = await prestoApp.inject({
      method: 'GET', url: `${PREFIXO}/advances`, headers: auth(tokenA),
    });
    expect(saldo.statusCode).toBe(200);
    const registro = (saldo.json() as Array<{ id: string; balanceCents: number }>)
      .find((item) => item.id === advanceId);
    expect(registro?.balanceCents).toBe(60_000);

    const eventos = await withTenant(tenantA, (tx) => tx.select()
      .from(expenseEvents)
      .where(and(
        eq(expenseEvents.tenantId, tenantA),
        eq(expenseEvents.expenseId, primeira.id),
      )));
    expect(eventos.map((evento) => evento.type)).toContain('advance_settled');
  });

  it('bloqueia período encerrado e permite submissão após exceção justificada', async () => {
    // Datas fixas e distintas: offsets relativos podem cair no mesmo mês e
    // colidir no índice único (tenant_id, period) entre testes da suíte.
    const data = new Date('2025-09-15T12:00:00.000Z');
    const period = data.toISOString().slice(0, 7);
    const fechamento = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/closings`,
      headers: auth(tokenA),
      payload: { period, closesAt: new Date().toISOString() },
    });
    expect(fechamento.statusCode).toBe(201);
    const closingId = (fechamento.json() as { id: string }).id;

    await criarPolitica({
      category: 'retroativo',
      costCenter: 'CC-RETRO',
      maxAutoApproveCents: 500_000,
      firstApprover: 'ana',
      secondApprover: 'bruno',
      secondThresholdCents: 600_000,
    });
    const despesa = await criarDespesa({
      description: 'Despesa retroativa justificada',
      amountCents: 5_000,
      category: 'retroativo',
      costCenter: 'CC-RETRO',
      receiptKey: 'recibo-periodo-001',
      spentAt: data.toISOString(),
    });

    const fechada = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/closings/${closingId}/close`,
      headers: auth(tokenA),
      payload: { actor: 'ana' },
    });
    expect(fechada.statusCode).toBe(200);
    expect(fechada.json()).toEqual(expect.objectContaining({
      id: closingId, status: 'closed',
    }));
    expect((fechada.json() as { closedAt: string }).closedAt).toBeTruthy();

    const bloqueada = await submeter(despesa.id);
    expect(bloqueada.statusCode).toBe(400);
    expect(bloqueada.json().error.code).toBe('PERIOD_CLOSED');

    const reaberta = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/closings/${closingId}/reopen`,
      headers: auth(tokenA),
      payload: {
        actor: 'ana',
        justification: 'Nota fiscal emitida após o fechamento do período.',
      },
    });
    expect(reaberta.statusCode).toBe(200);
    expect(reaberta.json()).toEqual(expect.objectContaining({
      id: closingId, status: 'open', closedAt: null,
      justification: 'Nota fiscal emitida após o fechamento do período.',
    }));

    const excecoes = await withTenant(tenantA, (tx) => tx.select()
      .from(closingExceptions)
      .where(and(
        eq(closingExceptions.tenantId, tenantA),
        eq(closingExceptions.closingId, closingId),
      )));
    expect(excecoes).toHaveLength(1);
    expect(excecoes[0]?.actor).toBe('ana');

    const liberada = await submeter(despesa.id);
    expect(liberada.statusCode).toBe(200);
    expect(liberada.json().status).toBe('approved');
  });

  it('mantém o período bloqueado depois de reaberto e fechado novamente', async () => {
    const data = new Date('2025-08-15T12:00:00.000Z');
    const period = data.toISOString().slice(0, 7);
    const fechamento = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/closings`,
      headers: auth(tokenA),
      payload: { period, closesAt: new Date().toISOString() },
    });
    expect(fechamento.statusCode).toBe(201);
    const closingId = (fechamento.json() as { id: string }).id;

    await criarPolitica({
      category: 'retroativo2',
      costCenter: 'CC-RETRO2',
      maxAutoApproveCents: 500_000,
      firstApprover: 'ana',
      secondApprover: 'bruno',
      secondThresholdCents: 600_000,
    });
    const despesa = await criarDespesa({
      description: 'Despesa após o segundo fechamento',
      amountCents: 5_000,
      category: 'retroativo2',
      costCenter: 'CC-RETRO2',
      receiptKey: 'recibo-periodo-002',
      spentAt: data.toISOString(),
    });

    expect((await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/closings/${closingId}/close`,
      headers: auth(tokenA),
      payload: { actor: 'ana' },
    })).statusCode).toBe(200);
    expect((await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/closings/${closingId}/reopen`,
      headers: auth(tokenA),
      payload: { actor: 'ana', justification: 'Segunda exceção autorizada.' },
    })).statusCode).toBe(200);
    const refechada = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/closings/${closingId}/close`,
      headers: auth(tokenA),
      payload: { actor: 'ana' },
    });
    expect(refechada.statusCode).toBe(200);

    const bloqueada = await submeter(despesa.id);
    expect(bloqueada.statusCode).toBe(400);
    expect(bloqueada.json().error.code).toBe('PERIOD_CLOSED');
  });

  it('agrega no lote contábil apenas despesas aprovadas do período e do tenant', async () => {
    // Período exclusivo desta suíte: nenhuma outra despesa aprovada deve entrar.
    const data = new Date('2025-05-15T12:00:00.000Z');
    const period = data.toISOString().slice(0, 7);
    await criarPolitica({
      category: 'lote',
      costCenter: 'CC-LOTE',
      maxAutoApproveCents: 25_000,
      firstApprover: 'ana',
      secondApprover: 'bruno',
      secondThresholdCents: 50_000,
    });

    const primeira = await criarDespesa({
      description: 'Item aprovado um',
      amountCents: 10_000,
      category: 'lote',
      costCenter: 'CC-LOTE',
      receiptKey: 'recibo-lote-001',
      spentAt: data.toISOString(),
    });
    const segunda = await criarDespesa({
      description: 'Item aprovado dois',
      amountCents: 20_000,
      category: 'lote',
      costCenter: 'CC-LOTE',
      receiptKey: 'recibo-lote-002',
      spentAt: data.toISOString(),
    });
    const rejeitada = await criarDespesa({
      description: 'Item rejeitado',
      amountCents: 30_000,
      category: 'lote',
      costCenter: 'CC-LOTE',
      receiptKey: 'recibo-lote-003',
      spentAt: data.toISOString(),
    });
    expect((await submeter(primeira.id)).json().status).toBe('approved');
    expect((await submeter(segunda.id)).json().status).toBe('approved');
    expect((await submeter(rejeitada.id)).json().status).toBe('pending_approval');
    const rejeicao = await decidir(rejeitada.id, 'reject', {
      actor: 'ana', parecer: 'Fora do orçamento.',
    });
    expect(rejeicao.statusCode).toBe(200);

    const execucoesAntes = (await execucoesEmail()).length;
    const lote = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/accounting-batches`,
      headers: auth(tokenA),
      payload: { period },
    });
    expect(lote.statusCode).toBe(201);
    const corpo = lote.json() as {
      period: string;
      totalCents: number;
      count: number;
      lines: Array<{ expenseId: string }>;
    };
    expect(corpo.period).toBe(period);
    expect(corpo.count).toBe(2);
    expect(corpo.totalCents).toBe(30_000);
    expect(corpo.lines.map((linha) => linha.expenseId).sort())
      .toEqual([primeira.id, segunda.id].sort());
    expect(corpo.lines.map((linha) => linha.expenseId)).not.toContain(rejeitada.id);
    expect(await execucoesEmail()).toHaveLength(execucoesAntes);
  });

  it('mantém eventos append-only e isola despesas, adiantamentos e lotes por tenant', async () => {
    const listaA = await prestoApp.inject({
      method: 'GET', url: `${PREFIXO}/expenses`, headers: auth(tokenA),
    });
    const primeiraId = (listaA.json() as Array<{ id: string }>)[0]?.id;
    expect(primeiraId).toBeTruthy();

    const eventos = await prestoApp.inject({
      method: 'GET',
      url: `${PREFIXO}/expenses/${primeiraId}/events`,
      headers: auth(tokenA),
    });
    expect(eventos.statusCode).toBe(200);
    const itens = eventos.json() as Array<{ type: string; createdAt: string }>;
    expect(itens.map((item) => item.type)).toEqual(['submitted', 'approved']);
    const datas = itens.map((item) => new Date(item.createdAt).getTime());
    expect(datas[0]!).toBeLessThanOrEqual(datas[1]!);

    await expect(withTenant(tenantA, async (tx) => {
      await tx.update(expenseEvents)
        .set({ type: 'adulterado' })
        .where(eq(expenseEvents.id, (await tx.select({ id: expenseEvents.id })
          .from(expenseEvents)
          .where(eq(expenseEvents.expenseId, primeiraId!))
          .limit(1))[0]!.id));
    })).rejects.toThrow();

    for (const recurso of ['expenses', 'advances', 'accounting-batches']) {
      const resposta = await prestoApp.inject({
        method: 'GET', url: `${PREFIXO}/${recurso}`, headers: auth(tokenB),
      });
      expect(resposta.statusCode).toBe(200);
      expect(resposta.json()).toEqual([]);
    }

    const buscaB = await prestoApp.inject({
      method: 'GET',
      url: `${PREFIXO}/expenses/${primeiraId}`,
      headers: auth(tokenB),
    });
    expect(buscaB.statusCode).toBe(404);
    expect(buscaB.json().error.code).toBe('NOT_FOUND');

    const webhook = await prestoApp.inject({
      method: 'POST',
      url: `${PREFIXO}/webhooks`,
      headers: auth(tokenB),
      payload: {},
    });
    expect(webhook.statusCode).toBe(404);
    expect(tenantB).not.toBe(tenantA);
  });

  it('nenhuma capacidade a homologar foi chamada e nenhum schema aceita credenciais', async () => {
    expect(await execucoesNaoHomologadas()).toEqual([]);
    const codigos = (await todasExecucoes()).map((item) => item.capabilityCode);
    expect(codigos.every((codigo) => codigo === 'email.send')).toBe(true);

    const tentativas = [
      {
        url: `${PREFIXO}/policies`,
        payload: {
          category: 'credenciais',
          costCenter: 'CC-SEGUR',
          maxAutoApproveCents: 1_000,
          firstApprover: 'ana',
          secondApprover: 'bruno',
          secondThresholdCents: 2_000,
          recipientEmail: 'financeiro@empresa-a.com',
          fiscalApiKey: 'nao-aceito',
        },
      },
      {
        url: `${PREFIXO}/expenses`,
        payload: {
          description: 'Despesa com dado proibido',
          amountCents: 1_000,
          currency: 'BRL',
          category: 'credenciais',
          costCenter: 'CC-SEGUR',
          spentAt: new Date().toISOString(),
          receiptKey: 'recibo-credencial-001',
          bankToken: 'nao-aceito',
        },
      },
      {
        url: `${PREFIXO}/advances`,
        payload: {
          collaboratorKey: 'colaborador-seguro',
          amountCents: 1_000,
          currency: 'BRL',
          cardNumber: '4111111111111111',
        },
      },
      {
        url: `${PREFIXO}/closings`,
        payload: {
          period: new Date().toISOString().slice(0, 7),
          closesAt: new Date().toISOString(),
          providerCredential: 'nao-aceito',
        },
      },
    ];

    for (const tentativa of tentativas) {
      const resposta = await prestoApp.inject({
        method: 'POST',
        url: tentativa.url,
        headers: auth(tokenA),
        payload: tentativa.payload,
      });
      expect(resposta.statusCode).toBe(400);
      expect(resposta.json().error.code).toBe('INVALID_REQUEST');
    }

    expect(await execucoesNaoHomologadas()).toEqual([]);
  });
});

