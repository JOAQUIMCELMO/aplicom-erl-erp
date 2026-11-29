import { and, eq, isNull } from 'drizzle-orm';
import { Pool } from 'pg';
import { uuidv7 } from 'uuidv7';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import {
  appCapabilities, appCredentials, apps, capabilities, executions,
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
  budgetApprovals, emailOutbox, inspections, notifications, plateHistory, serviceOrderEvents,
} from '../../src/db/schema.js';
import { app as oficinaApp } from '../../src/server/app.js';
import { resetOficinaDb } from '../helpers/db.js';

type Seed = Awaited<ReturnType<typeof seedFase1>> & {
  oficina?: { id: string };
  oficinaClientId?: string;
  oficinaClientSecret?: string;
};

let s: Seed;
let tokenA: string;
let tokenB: string;
let tenantA: string;
let tenantB: string;
let clientId: string;
let clientSecret: string;

const PREFIXO = '/api/v1/oficina';
const DIA = 86_400_000;

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

function post(url: string, payload: unknown = {}, token = tokenA) {
  return oficinaApp.inject({
    method: 'POST', url, headers: auth(token), payload,
  });
}

function get(url: string, token = tokenA) {
  return oficinaApp.inject({ method: 'GET', url, headers: auth(token) });
}

function todasExecucoes() {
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
      || codigo.includes('refund')
      || codigo.includes('vehicle.data_query');
  });
}

/**
 * O seed do Core devolve oficina/oficinaClientId/oficinaClientSecret. Quando
 * executamos antes dessa alteração, garantimos de forma idempotente os mesmos
 * vínculos necessários para que `email.send` seja uma capacidade real.
 */
async function garantirAcessoOficinaNoCore(appIdDoSeed?: string) {
  const [app] = await adminDb.select().from(apps)
    .where(appIdDoSeed ? eq(apps.id, appIdDoSeed) : eq(apps.code, 'APLICOM_OFICINA'))
    .limit(1);
  if (!app) throw new Error('App APLICOM_OFICINA ausente no seed do Core.');

  const [credencial] = await adminDb.select().from(appCredentials)
    .where(eq(appCredentials.clientId, clientId)).limit(1);
  if (!credencial) {
    await adminDb.insert(appCredentials).values({
      id: uuidv7(), appId: app.id, tenantId: tenantA,
      clientId, secretHash: await hashSenha(clientSecret),
    });
  }

  const [capacidade] = await adminDb.select().from(capabilities)
    .where(eq(capabilities.code, 'email.send')).limit(1);
  if (!capacidade) throw new Error('Capacidade email.send ausente no seed do Core.');

  const [permissao] = await adminDb.select().from(servicePermissions).where(and(
    eq(servicePermissions.tenantId, tenantA),
    eq(servicePermissions.appId, app.id),
    eq(servicePermissions.capabilityId, capacidade.id),
    isNull(servicePermissions.revokedAt),
  )).limit(1);
  if (!permissao) {
    await adminDb.insert(servicePermissions).values({
      id: uuidv7(), tenantId: tenantA, appId: app.id,
      capabilityId: capacidade.id, grantedBy: app.id,
    });
  }

  await adminDb.insert(appCapabilities).values({
    id: uuidv7(), appId: app.id, capabilityId: capacidade.id,
  }).onConflictDoNothing();

  const { inicio, fim } = janelaAtual();
  await adminDb.insert(quotaCounters).values({
    id: uuidv7(), tenantId: tenantA, appId: app.id,
    capabilityId: capacidade.id, windowStart: inicio, windowEnd: fim,
    used: 0, limitOverride: 1000,
  }).onConflictDoNothing();
}

async function criarVeiculo(payload: {
  customerName?: string;
  customerEmail?: string;
  make?: string;
  model?: string;
  modelYear?: number;
  plate: string;
}, token = tokenA) {
  const resposta = await post(`${PREFIXO}/vehicles`, {
    customerName: 'Cliente Teste',
    customerEmail: 'cliente@empresa-a.com',
    make: 'Fiat',
    model: 'Uno',
    ...payload,
  }, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; activePlate: string; customerEmail: string };
}

async function criarPeca(payload: {
  sku: string;
  unitCostCents: number;
  quantityOnHand: number;
  description?: string;
  minQuantity?: number;
}) {
  const resposta = await post(`${PREFIXO}/parts`, {
    description: 'Peça de teste',
    ...payload,
  });
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; quantityOnHand: number };
}

async function criarBox(code: string) {
  const resposta = await post(`${PREFIXO}/bays`, { code });
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string };
}

async function criarOrdem(payload: {
  vehicleId: string;
  diagnostic?: string;
  entryAt?: string;
  customerEmail?: string;
}, token = tokenA) {
  const resposta = await post(`${PREFIXO}/service-orders`, {
    diagnostic: 'Diagnóstico inicial da oficina',
    ...payload,
  }, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; status: string; plate: string };
}

async function prepararOrcamento(orderId: string) {
  const budget = await post(`${PREFIXO}/service-orders/${orderId}/budget`, {});
  expect(budget.statusCode).toBe(201);
  const aprovacao = await post(`${PREFIXO}/budgets/${(budget.json() as { id: string }).id}/approve`, {
    actor: 'cliente', approvalRecord: `PROTO-${orderId}`.slice(0, 200),
  });
  expect(aprovacao.statusCode).toBe(200);
  return budget.json() as { id: string; totalCents: number };
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1() as Seed;
  tenantA = s.empresaA.id;
  tenantB = s.empresaB.id;
  clientId = s.oficinaClientId ?? 'oficina.empresa-a';
  clientSecret = s.oficinaClientSecret ?? 'segredo-teste';
  await garantirAcessoOficinaNoCore(s.oficina?.id);

  tokenA = emitirToken({
    subjectType: 'user',
    subjectId: s.usuario.id,
    appId: 'APLICOM_OFICINA',
    tenantId: tenantA,
    scope: 'full',
  });
  tokenB = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_OFICINA',
    tenantId: tenantB,
    scope: 'full',
  });

  // JWKS e email.send são buscados por HTTP; inject cobre as rotas do app.
  await coreApp.listen({ host: '127.0.0.1', port: 55_457 });
  await oficinaApp.listen({ host: '127.0.0.1', port: 3007 });
  await resetOficinaDb();
  limparCacheToken();
});

afterAll(async () => {
  await oficinaApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('APLICOM OFICINA — fatia vertical com Core real', () => {
  it('expõe health sem token, recusa requisições sem pessoa autenticada e tokens de máquina', async () => {
    const health = await oficinaApp.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'APLICOM OFICINA' });

    const semToken = await oficinaApp.inject({
      method: 'GET', url: `${PREFIXO}/vehicles`,
    });
    expect(semToken.statusCode).toBe(401);
    expect(semToken.json().error.code).toBe('UNAUTHORIZED');
    expect(typeof semToken.json().trace_id).toBe('string');

    const maquina = await coreApp.inject({
      method: 'POST',
      url: '/api/v1/auth/token',
      payload: { grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret },
    });
    expect(maquina.statusCode).toBe(200);
    const comMaquina = await get(`${PREFIXO}/vehicles`, maquina.json().access_token);
    expect(comMaquina.statusCode).toBe(401);
    expect(comMaquina.json().error.code).toBe('UNAUTHORIZED');
  });

  it('normaliza placas, converte legada→Mercosul e registra origem derivada de A–J', async () => {
    const invalida = await criarVeiculoRaw('ABC@1234');
    expect(invalida.statusCode).toBe(400);
    expect(invalida.json().error.code).toBe('PLATE_NOT_VALID');

    const legada = await criarVeiculo({ plate: ' abc-1234 ' });
    expect(legada.activePlate).toBe('ABC1234');

    const convertida = await post(`${PREFIXO}/vehicles/${legada.id}/convert-plate`, {
      actor: 'atendente-a',
    });
    expect(convertida.statusCode).toBe(200);
    expect(convertida.json()).toEqual(expect.objectContaining({
      origem: 'ABC1234',
      placa: 'ABC1C34',
    }));
    expect(convertida.json().conversionRule).toContain('SEGUNDO_NUMERO');

    const historico = (await get(`${PREFIXO}/vehicles/${legada.id}/plates`)).json() as Array<{
      plate: string; originPlate: string | null; conversionRule: string | null;
      convertedAt: string | null; validFrom: string; validTo: string | null;
    }>;
    expect(historico).toHaveLength(2);
    const origem = historico.find((linha) => linha.plate === 'ABC1234');
    const vigente = historico.find((linha) => linha.plate === 'ABC1C34');
    expect(origem?.validTo).toBeTruthy();
    expect(vigente?.originPlate).toBe('ABC1234');
    expect(vigente?.conversionRule).toBeTruthy();
    expect(vigente?.convertedAt).toBeTruthy();
    expect(vigente?.validTo).toBeNull();

    const mercosul = await criarVeiculo({ plate: 'XYZ-9B12' });
    expect(mercosul.activePlate).toBe('XYZ9B12');
    const historicoMercosul = (await get(`${PREFIXO}/vehicles/${mercosul.id}/plates`)).json() as Array<{
      plate: string; originPlate: string | null; conversionRule: string | null;
    }>;
    const origemDerivada = historicoMercosul.find((linha) => linha.plate === 'XYZ9112');
    const ativa = historicoMercosul.find((linha) => linha.plate === 'XYZ9B12');
    expect(origemDerivada).toBeTruthy();
    expect(origemDerivada?.originPlate).toBeNull();
    expect(ativa?.originPlate).toBe('XYZ9112');
    expect(ativa?.conversionRule).toBeTruthy();
  });

  it('aceita placa Mercosul K–Z como nativa, sem origem cinza', async () => {
    const nativa = await criarVeiculo({ plate: 'QRS2K45' });
    expect(nativa.activePlate).toBe('QRS2K45');
    const historico = (await get(`${PREFIXO}/vehicles/${nativa.id}/plates`)).json() as Array<{
      plate: string; originPlate: string | null; conversionRule: string | null;
      originPlatePresente: boolean;
    }>;
    expect(historico).toHaveLength(1);
    expect(historico[0]?.plate).toBe('QRS2K45');
    expect(historico[0]?.originPlate).toBeNull();
    expect(historico[0]?.conversionRule).toBeNull();

    const segundaConversao = await post(`${PREFIXO}/vehicles/${nativa.id}/convert-plate`, {
      actor: 'atendente-a',
    });
    expect(segundaConversao.statusCode).toBe(400);
    expect(segundaConversao.json().error.code).toBe('INVALID_STATE');
  });

  it('devolve 409 PLATE_CONFLICT e encontra veículo por placa histórica', async () => {
    const veiculo = await criarVeiculo({ plate: 'DEF4567' });
    const conflito = await criarVeiculoRaw('DEF4F67');
    expect(conflito.statusCode).toBe(409);
    expect(conflito.json().error.code).toBe('PLATE_CONFLICT');

    await post(`${PREFIXO}/vehicles/${veiculo.id}/convert-plate`, { actor: 'atendente-a' });
    const porLegada = await get(`${PREFIXO}/vehicles?plate=DEF4567`);
    const porMercosul = await get(`${PREFIXO}/vehicles?plate=DEF4F67`);
    expect(porLegada.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: veiculo.id }),
    ]));
    expect(porMercosul.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: veiculo.id }),
    ]));

    // Baixa/encerramento não libera a placa para reaproveitamento.
    await withTenant(tenantA, async (tx) => {
      await tx.update(plateHistory)
        .set({ validTo: new Date() })
        .where(and(
          eq(plateHistory.tenantId, tenantA),
          eq(plateHistory.vehicleId, veiculo.id),
          eq(plateHistory.plate, 'DEF4F67'),
        ));
    });
    const reaproveitada = await criarVeiculoRaw('DEF4F67');
    expect(reaproveitada.statusCode).toBe(409);
    expect(reaproveitada.json().error.code).toBe('PLATE_CONFLICT');
  });

  it('mantém vigência histórica e a OS resolve a placa na data de entrada', async () => {
    const veiculo = await criarVeiculo({ plate: 'GHI1234' });
    const futuro = new Date(Date.now() + 10 * DIA);
    const troca = await post(`${PREFIXO}/vehicles/${veiculo.id}/plates`, {
      plate: 'GHI5678', validFrom: futuro.toISOString(),
    });
    expect(troca.statusCode).toBe(200);

    const antiga = await criarOrdem({
      vehicleId: veiculo.id,
      entryAt: new Date(Date.now() - DIA).toISOString(),
    });
    expect(antiga.plate).toBe('GHI1234');
    const nova = await criarOrdem({
      vehicleId: veiculo.id,
      entryAt: new Date(futuro.getTime() + 3_600_000).toISOString(),
    });
    expect(nova.plate).toBe('GHI5678');

    // Sem placa vigente na data de entrada, a OS falha de forma segura.
    const semVigenciaVeiculo = await criarVeiculo({ plate: 'GHI9012' });
    await withTenant(tenantA, async (tx) => {
      await tx.update(plateHistory).set({ validTo: new Date() }).where(and(
        eq(plateHistory.tenantId, tenantA),
        eq(plateHistory.vehicleId, semVigenciaVeiculo.id),
        isNull(plateHistory.validTo),
      ));
    });
    const semVigencia = await post(`${PREFIXO}/service-orders`, {
      vehicleId: semVigenciaVeiculo.id,
      diagnostic: 'Entrada após o encerramento da vigência',
      entryAt: new Date(Date.now() + DIA).toISOString(),
    });
    expect(semVigencia.statusCode).toBe(400);
    expect(semVigencia.json().error.code).toBe('PLATE_NOT_VALID');
  });

  it('não inicia OS sem orçamento aprovado', async () => {
    const veiculo = await criarVeiculo({ plate: 'JKL1234' });
    const ordem = await criarOrdem({ vehicleId: veiculo.id });
    const item = await post(`${PREFIXO}/service-orders/${ordem.id}/items`, {
      kind: 'labor', description: 'Mão de obra de diagnóstico',
      quantity: 2, unitPriceCents: 5000,
    });
    expect(item.statusCode).toBe(201);

    const semOrcamento = await post(`${PREFIXO}/service-orders/${ordem.id}/start`, {});
    expect(semOrcamento.statusCode).toBe(400);
    expect(semOrcamento.json().error.code).toBe('BUDGET_NOT_APPROVED');

    const budget = await post(`${PREFIXO}/service-orders/${ordem.id}/budget`, {});
    expect(budget.statusCode).toBe(201);
    expect((budget.json() as { totalCents: number }).totalCents).toBe(10_000);

    const pendente = await post(`${PREFIXO}/service-orders/${ordem.id}/start`, {});
    expect(pendente.statusCode).toBe(400);
    expect(pendente.json().error.code).toBe('BUDGET_NOT_APPROVED');

    const aprovacao = await post(`${PREFIXO}/budgets/${(budget.json() as { id: string }).id}/approve`, {
      actor: 'cliente', approvalRecord: 'PROTO-APROVACAO-001',
    });
    expect(aprovacao.statusCode).toBe(200);
    expect(aprovacao.json()).toEqual(expect.objectContaining({ status: 'approved' }));

    const iniciada = await post(`${PREFIXO}/service-orders/${ordem.id}/start`, {});
    expect(iniciada.statusCode).toBe(200);
    expect(iniciada.json()).toEqual(expect.objectContaining({ status: 'in_progress' }));
  });

  it('bloqueia estoque insuficiente sem decremento parcial e baixa de forma atômica', async () => {
    const pecaA = await criarPeca({ sku: 'ESTOQUE-A', unitCostCents: 1000, quantityOnHand: 5 });
    const pecaB = await criarPeca({ sku: 'ESTOQUE-B', unitCostCents: 2000, quantityOnHand: 1 });
    const veiculo = await criarVeiculo({ plate: 'MNO1234' });

    const insuficiente = await criarOrdem({ vehicleId: veiculo.id });
    expect((await post(`${PREFIXO}/service-orders/${insuficiente.id}/items`, {
      kind: 'part', partId: pecaA.id, quantity: 6,
    })).statusCode).toBe(201);
    expect((await post(`${PREFIXO}/service-orders/${insuficiente.id}/items`, {
      kind: 'part', partId: pecaB.id, quantity: 1,
    })).statusCode).toBe(201);
    await prepararOrcamento(insuficiente.id);
    const negada = await post(`${PREFIXO}/service-orders/${insuficiente.id}/start`, {});
    expect(negada.statusCode).toBe(400);
    expect(negada.json().error.code).toBe('ESTOQUE_INSUFICIENTE');
    expect(((await get(`${PREFIXO}/service-orders/${insuficiente.id}`)).json() as { status: string }).status)
      .toBe('draft');

    const pecasDepois = (await get(`${PREFIXO}/parts`)).json() as Array<{
      id: string; quantityOnHand: number;
    }>;
    expect(pecasDepois.find((peca) => peca.id === pecaA.id)?.quantityOnHand).toBe(5);
    expect(pecasDepois.find((peca) => peca.id === pecaB.id)?.quantityOnHand).toBe(1);

    const suficiente = await criarOrdem({ vehicleId: veiculo.id });
    expect((await post(`${PREFIXO}/service-orders/${suficiente.id}/items`, {
      kind: 'part', partId: pecaA.id, quantity: 2,
    })).statusCode).toBe(201);
    expect((await post(`${PREFIXO}/service-orders/${suficiente.id}/items`, {
      kind: 'part', partId: pecaB.id, quantity: 1,
    })).statusCode).toBe(201);
    await prepararOrcamento(suficiente.id);
    const iniciada = await post(`${PREFIXO}/service-orders/${suficiente.id}/start`, {});
    expect(iniciada.statusCode).toBe(200);

    const saldos = (await get(`${PREFIXO}/parts`)).json() as Array<{
      id: string; quantityOnHand: number;
    }>;
    expect(saldos.find((peca) => peca.id === pecaA.id)?.quantityOnHand).toBe(3);
    expect(saldos.find((peca) => peca.id === pecaB.id)?.quantityOnHand).toBe(0);
    expect(saldos.every((peca) => peca.quantityOnHand >= 0)).toBe(true);
  });

  it('impede sobreposição de box/horário e permite reservas adjacentes', async () => {
    const box = await criarBox('BOX-01');
    const outraBox = await criarBox('BOX-02');
    const veiculo = await criarVeiculo({ plate: 'PQR1234' });
    const ordem = await criarOrdem({ vehicleId: veiculo.id });
    const inicio = Date.now() + 3 * DIA;
    const fim = inicio + 3_600_000;

    const primeira = await post(`${PREFIXO}/service-orders/${ordem.id}/appointments`, {
      bayId: box.id, team: 'Equipe A',
      startsAt: new Date(inicio).toISOString(), endsAt: new Date(fim).toISOString(),
    });
    expect(primeira.statusCode).toBe(201);

    const sobreposta = await post(`${PREFIXO}/service-orders/${ordem.id}/appointments`, {
      bayId: box.id, team: 'Equipe B',
      startsAt: new Date(inicio + 1_800_000).toISOString(),
      endsAt: new Date(fim + 1_800_000).toISOString(),
    });
    expect(sobreposta.statusCode).toBe(409);
    expect(sobreposta.json().error.code).toBe('SCHEDULE_CONFLICT');

    const adjacente = await post(`${PREFIXO}/service-orders/${ordem.id}/appointments`, {
      bayId: box.id, team: 'Equipe B',
      startsAt: new Date(fim).toISOString(),
      endsAt: new Date(fim + 3_600_000).toISOString(),
    });
    expect(adjacente.statusCode).toBe(201);

    const outra = await post(`${PREFIXO}/service-orders/${ordem.id}/appointments`, {
      bayId: outraBox.id, team: 'Equipe C',
      startsAt: new Date(inicio).toISOString(), endsAt: new Date(fim).toISOString(),
    });
    expect(outra.statusCode).toBe(201);
  });

  it('registra aprovação, conclui com email.send, é idempotente e mantém append-only', async () => {
    const veiculo = await criarVeiculo({
      plate: 'STU1234', customerEmail: 'avisos@empresa-a.com',
    });
    const peca = await criarPeca({ sku: 'APROVACAO-1', unitCostCents: 1500, quantityOnHand: 4 });
    const ordem = await criarOrdem({ vehicleId: veiculo.id });
    expect((await post(`${PREFIXO}/service-orders/${ordem.id}/items`, {
      kind: 'part', partId: peca.id, quantity: 1,
    })).statusCode).toBe(201);
    expect((await post(`${PREFIXO}/service-orders/${ordem.id}/items`, {
      kind: 'labor', description: 'Montagem final', quantity: 1, unitPriceCents: 2500,
    })).statusCode).toBe(201);
    const budget = await prepararOrcamento(ordem.id);
    expect(budget.totalCents).toBe(4000);

    const aprovacoes = await withTenant(tenantA, (tx) => tx.select().from(budgetApprovals));
    const aprovacao = aprovacoes.find((registro) => registro.budgetId === budget.id);
    expect(aprovacao?.actor).toBe('cliente');
    expect(aprovacao?.approvalRecord).toContain('PROTO-');

    const inspecao = await post(`${PREFIXO}/service-orders/${ordem.id}/inspections`, {
      phase: 'entry',
      checklist: [{ item: 'Freios', ok: true, observacao: 'Sem folga' }],
      photoKeys: ['foto-entrada-1'],
    });
    expect(inspecao.statusCode).toBe(201);
    expect(inspecao.json()).toEqual(expect.objectContaining({
      phase: 'entry', photoKeys: ['foto-entrada-1'],
    }));

    expect((await post(`${PREFIXO}/service-orders/${ordem.id}/start`, {})).statusCode).toBe(200);
    const antes = (await execucoesEmail()).length;
    const concluida = await post(`${PREFIXO}/service-orders/${ordem.id}/complete`, {});
    expect(concluida.statusCode).toBe(200);
    expect(concluida.json()).toEqual(expect.objectContaining({ status: 'ready' }));
    const depois = await execucoesEmail();
    expect(depois).toHaveLength(antes + 1);

    const notificacoes = (await get(`${PREFIXO}/service-orders/${ordem.id}/notifications`)).json() as Array<{
      executionId: string; traceId: string; connectorVersion: string;
      idempotencyKey: string; email: string;
    }>;
    expect(notificacoes).toHaveLength(1);
    const execucaoReady = depois.find(
      (item) => item.idempotencyKey === `oficina-os-${ordem.id}-ready`,
    );
    expect(notificacoes[0]).toEqual(expect.objectContaining({
      executionId: execucaoReady?.id,
      idempotencyKey: `oficina-os-${ordem.id}-ready`,
      email: 'avisos@empresa-a.com',
    }));
    expect(notificacoes[0]?.traceId).toBeTruthy();
    expect(notificacoes[0]?.connectorVersion).toBeTruthy();
    const eventosOutbox = await withTenant(tenantA, (tx) => tx.select()
      .from(emailOutbox)
      .where(eq(emailOutbox.idempotencyKey, `oficina-os-${ordem.id}-ready`)));
    expect(eventosOutbox).toHaveLength(1);
    expect(eventosOutbox[0]?.status).toBe('publicado');
    expect(eventosOutbox[0]?.executionId).toBe(execucaoReady?.id);

    const view = (await get(`${PREFIXO}/service-orders/${ordem.id}`)).json() as {
      events: Array<{ type: string }>;
      integracoes: Array<{ destino: string; via: string }>;
      budget: { status: string };
      inspections: Array<{ phase: string }>;
    };
    expect(view.events.map((evento) => evento.type)).toContain('completed');
    expect(view.integracoes).toEqual(expect.arrayContaining([
      expect.objectContaining({ destino: 'APLICOM_IAVENDAI', via: 'metadado' }),
    ]));
    expect(view.budget.status).toBe('approved');
    expect(view.inspections).toHaveLength(1);

    const repetida = await post(`${PREFIXO}/service-orders/${ordem.id}/complete`, {});
    expect(repetida.statusCode).toBe(200);
    expect((repetida.json() as { status: string }).status).toBe('ready');
    expect(await execucoesEmail()).toHaveLength(antes + 1);
    expect((await get(`${PREFIXO}/service-orders/${ordem.id}/notifications`)).json() as unknown[])
      .toHaveLength(1);

    const fechada = await post(`${PREFIXO}/service-orders/${ordem.id}/close`, {});
    expect(fechada.statusCode).toBe(200);
    expect((fechada.json() as {
      status: string;
      accountingMetadata: { destino: string; via: string; totalCents: number };
    })).toEqual(expect.objectContaining({
      status: 'closed',
      accountingMetadata: expect.objectContaining({
        destino: 'APLICOM_IAVENDAI', via: 'metadado', totalCents: 4000,
      }),
    }));

    const tabelas = [
      { tabela: budgetApprovals, id: aprovacao!.id },
      { tabela: inspections, id: (inspecao.json() as { id: string }).id },
      { tabela: notifications, id: (await withTenant(tenantA, (tx) => tx.select().from(notifications)))[0]!.id },
      { tabela: serviceOrderEvents, id: view.events.length > 0
        ? (await withTenant(tenantA, (tx) => tx.select().from(serviceOrderEvents)))[0]!.id
        : '' },
    ];
    for (const { tabela, id } of tabelas) {
      await expect(withTenant(tenantA, async (tx) => {
        // @ts-expect-error tabelas possuem colunas diferentes; todas são append-only.
        await tx.update(tabela).set({ createdAt: new Date() }).where(eq(tabela.id, id));
      })).rejects.toThrow();
    }
  });

  it('nega vehicle.data_query e fiscal.document_process antes de validar o corpo', async () => {
    const veiculo = await criarVeiculo({ plate: 'VWX1234' });
    const ordem = await criarOrdem({ vehicleId: veiculo.id });
    const execucoesAntes = await todasExecucoes();

    const consulta = await post(`${PREFIXO}/vehicles/${veiculo.id}/data-query`, {
      plateApiKey: 'segredo', providerToken: 'segredo',
    });
    expect(consulta.statusCode).toBe(403);
    expect(consulta.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(consulta.json().error.message).toContain('homologação');
    expect(consulta.json().error.details).toEqual(expect.objectContaining({
      capability: 'vehicle.data_query',
    }));

    const nota = await post(`${PREFIXO}/service-orders/${ordem.id}/invoice`, {
      fiscalApiKey: 'segredo', bankToken: 'segredo',
    });
    expect(nota.statusCode).toBe(403);
    expect(nota.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(nota.json().error.details).toEqual(expect.objectContaining({
      capability: 'fiscal.document_process',
    }));

    expect(((await get(`${PREFIXO}/service-orders/${ordem.id}`)).json() as { status: string }).status)
      .toBe('draft');
    expect(await todasExecucoes()).toHaveLength(execucoesAntes.length);
    expect(await execucoesNaoHomologadas()).toEqual([]);
  });

  it('isolada tenants A e B sem deduzir placas entre empresas', async () => {
    const veiculoA = await criarVeiculo({ plate: 'YZA1234' });
    const listaB = await get(`${PREFIXO}/vehicles`, tokenB);
    expect(listaB.statusCode).toBe(200);
    expect(listaB.json()).toEqual([]);
    const buscaB = await get(`${PREFIXO}/vehicles/${veiculoA.id}`, tokenB);
    expect(buscaB.statusCode).toBe(404);
    expect(buscaB.json().error.code).toBe('NOT_FOUND');
    const ordensB = await get(`${PREFIXO}/service-orders`, tokenB);
    expect(ordensB.json()).toEqual([]);

    // A mesma placa do tenant A é livre no tenant B: nada é deduzido entre tenants.
    const veiculoB = await criarVeiculo({ plate: 'YZA1234' }, tokenB);
    const encontradosB = (await get(`${PREFIXO}/vehicles?plate=YZA1234`, tokenB)).json() as Array<{
      id: string;
    }>;
    expect(encontradosB.map((item) => item.id)).toEqual([veiculoB.id]);
    const encontradosA = (await get(`${PREFIXO}/vehicles?plate=YZA1234`)).json() as Array<{
      id: string;
    }>;
    expect(encontradosA.map((item) => item.id)).toEqual([veiculoA.id]);

    const pecaA = await criarPeca({ sku: 'ISOLAMENTO-A', unitCostCents: 100, quantityOnHand: 2 });
    const ordemB = await criarOrdem({ vehicleId: veiculoB.id }, tokenB);
    const cruzada = await post(`${PREFIXO}/service-orders/${ordemB.id}/items`, {
      kind: 'part', partId: pecaA.id, quantity: 1,
    }, tokenB);
    expect(cruzada.statusCode).toBe(404);

    // Sem contexto de tenant, a política fail-closed devolve zero linhas —
    // mesmo para a role de runtime e mesmo com RLS FORCE.
    const semContexto = new Pool({
      connectionString: 'postgres://oficina_app:dev@127.0.0.1:55432/aplicom_oficina',
      max: 1,
    });
    try {
      const { rows:politicas } = await semContexto.query<{
        relrowsecurity: boolean; relforcerowsecurity: boolean;
      }>(`
        SELECT relrowsecurity, relforcerowsecurity
        FROM pg_class WHERE relname = 'vehicles'
      `);
      expect(politicas[0]).toEqual(expect.objectContaining({
        relrowsecurity: true, relforcerowsecurity: true,
      }));
      const { rows } = await semContexto.query<{ total: number }>(
        'SELECT count(*)::int AS total FROM vehicles',
      );
      expect(rows[0]?.total).toBe(0);
    } finally {
      await semContexto.end();
    }
  });

  it('rejeita campos de credencial, não inventa webhooks e nunca executa capacidade a homologar', async () => {
    const veiculo = await criarVeiculo({ plate: 'BCD1234' });
    const ordem = await criarOrdem({ vehicleId: veiculo.id });
    const tentativas = [
      {
        url: `${PREFIXO}/vehicles`,
        payload: {
          customerName: 'Cliente', customerEmail: 'cliente@empresa-a.com',
          make: 'Fiat', model: 'Uno', plate: 'CDE1234', plateApiKey: 'nao-aceito',
        },
      },
      {
        url: `${PREFIXO}/parts`,
        payload: {
          sku: 'SEGURANCA-1', description: 'Peça', unitCostCents: 100,
          quantityOnHand: 1, providerToken: 'nao-aceito',
        },
      },
      {
        url: `${PREFIXO}/bays`,
        payload: { code: 'BOX-SEGURANCA', webhookUrl: 'nao-aceito' },
      },
      {
        url: `${PREFIXO}/service-orders`,
        payload: {
          vehicleId: veiculo.id, diagnostic: 'Diagnóstico',
          bankToken: 'nao-aceito',
        },
      },
      {
        url: `${PREFIXO}/service-orders/${ordem.id}/items`,
        payload: {
          kind: 'labor', description: 'Serviço', quantity: 1,
          unitPriceCents: 100, cardNumber: '4111111111111111',
        },
      },
      {
        url: `${PREFIXO}/service-orders/${ordem.id}/inspections`,
        payload: {
          phase: 'entry', checklist: [{ item: 'Luzes', ok: true }],
          photoKeys: ['chave-1'], imageData: 'nao-aceito',
        },
      },
    ];
    for (const tentativa of tentativas) {
      const resposta = await post(tentativa.url, tentativa.payload);
      expect(resposta.statusCode).toBe(400);
      expect(resposta.json().error.code).toBe('INVALID_REQUEST');
    }

    for (const url of [`${PREFIXO}/webhooks`, `${PREFIXO}/plates/lookup`]) {
      const resposta = await post(url, {});
      expect(resposta.statusCode).toBe(404);
      expect(resposta.json().error.code).toBe('NOT_FOUND');
    }

    const codigos = (await todasExecucoes()).map((item) => item.capabilityCode);
    expect(codigos.length).toBeGreaterThan(0);
    expect(codigos.every((codigo) => codigo === 'email.send')).toBe(true);
    expect(await execucoesNaoHomologadas()).toEqual([]);

    const pool = new Pool({
      connectionString: process.env.OFICINA_DATABASE_ADMIN_URL, max: 1,
    });
    try {
      const { rows } = await pool.query(`
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND (
          column_name ILIKE '%token%' OR column_name ILIKE '%secret%'
          OR column_name ILIKE '%password%' OR column_name ILIKE '%api_key%'
          OR column_name ILIKE '%card%' OR column_name ILIKE '%webhook%'
          OR column_name ILIKE '%credential%'
        )
      `);
      expect(rows).toEqual([]);
    } finally {
      await pool.end();
    }
  });
});

function criarVeiculoRaw(plate: string) {
  return post(`${PREFIXO}/vehicles`, {
    customerName: 'Cliente Teste',
    customerEmail: 'cliente@empresa-a.com',
    make: 'Fiat',
    model: 'Uno',
    plate,
  });
}
