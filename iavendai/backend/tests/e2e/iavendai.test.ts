import {
  capacidadeExecutavel, dependenciasDe,
} from '@aplicom/base';
import { and, eq } from 'drizzle-orm';
import { Pool } from 'pg';
import { uuidv7 } from 'uuidv7';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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
  accountReclassifications, accounts, emailOutbox, iavendaiEvents, inventoryMovements, journalEntries,
  journalLines, notifications, periods, reconciliations, statementLines,
} from '../../src/db/schema.js';
import { app as iavendaiApp } from '../../src/server/app.js';
import { resetIavendaiDb } from '../helpers/db.js';

type Seed = Awaited<ReturnType<typeof seedFase1>> & {
  iavendai?: { id: string };
  iavendaiClientId?: string;
  iavendaiClientSecret?: string;
};

let s: Seed;
let tokenA: string;
let tokenB: string;
let tenantA: string;
let tenantB: string;
let clientId: string;
let clientSecret: string;

const PREFIXO = '/api/v1/iavendai';
const DIA = 86_400_000;

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

function post(url: string, payload: unknown = {}, token = tokenA) {
  return iavendaiApp.inject({
    method: 'POST', url, headers: auth(token), payload,
  });
}

function get(url: string, token = tokenA) {
  return iavendaiApp.inject({ method: 'GET', url, headers: auth(token) });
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
      || codigo.includes('charge');
  });
}

async function garantirAcessoIavendaiNoCore(appIdDoSeed?: string) {
  const [app] = await adminDb.select().from(apps)
    .where(appIdDoSeed ? eq(apps.id, appIdDoSeed) : eq(apps.code, 'APLICOM_IAVENDAI'))
    .limit(1);
  if (!app) throw new Error('App APLICOM_IAVENDAI ausente no seed do Core.');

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

async function criarConta(input: {
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  parentId?: string;
  active?: boolean;
}, token = tokenA) {
  const resposta = await post(`${PREFIXO}/accounts`, {
    name: 'Conta de teste',
    ...input,
  }, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as {
    id: string; code: string; name: string; type: string; parentId: string | null;
    active: boolean; tenantId: string; createdAt: string;
  };
}

async function criarLancamento(input: {
  description: string;
  lines: Array<{ accountId: string; debitCents: number; creditCents: number }>;
  entryDate?: string;
  periodId?: string;
}, token = tokenA) {
  const resposta = await post(`${PREFIXO}/journal-entries`, input, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as {
    id: string; entryDate: string; description: string; status: string;
    periodId: string | null; totalDebitCents: number; totalCreditCents: number;
    createdAt: string;
  };
}

async function criarPeriodo(input: {
  code: string; startsAt: string; endsAt: string;
}, token = tokenA) {
  const resposta = await post(`${PREFIXO}/periods`, input, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as {
    id: string; code: string; startsAt: string; endsAt: string;
    closedAt: string | null; createdAt: string;
  };
}

function linhasDoDiario() {
  return withTenant(tenantA, (tx) => tx.select().from(journalLines));
}

function eventosDoDominio() {
  return withTenant(tenantA, (tx) => tx.select().from(iavendaiEvents));
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1() as Seed;
  tenantA = s.empresaA.id;
  tenantB = s.empresaB.id;
  clientId = s.iavendaiClientId ?? 'iavendai.empresa-a';
  clientSecret = s.iavendaiClientSecret ?? 'segredo-teste';
  await garantirAcessoIavendaiNoCore(s.iavendai?.id);

  tokenA = emitirToken({
    subjectType: 'user',
    subjectId: s.usuario.id,
    appId: 'APLICOM_IAVENDAI',
    tenantId: tenantA,
    scope: 'full',
  });
  tokenB = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_IAVENDAI',
    tenantId: tenantB,
    scope: 'full',
  });

  // JWKS e email.send são buscados por HTTP; inject cobre as rotas do app.
  await coreApp.listen({ host: '127.0.0.1', port: 55_461 });
  await iavendaiApp.listen({ host: '127.0.0.1', port: 3008 });
  await resetIavendaiDb();
  limparCacheToken();
});

afterAll(async () => {
  await iavendaiApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('APLICOM IAVENDAI — fatia vertical com Core real', () => {
  it('expõe health sem token e recusa requisições sem pessoa autenticada e tokens de máquina', async () => {
    const health = await iavendaiApp.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'APLICOM IAVENDAI' });

    const semToken = await iavendaiApp.inject({
      method: 'GET', url: `${PREFIXO}/organizations`,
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
    const comMaquina = await get(`${PREFIXO}/organizations`, maquina.json().access_token);
    expect(comMaquina.statusCode).toBe(401);
    expect(comMaquina.json().error.code).toBe('UNAUTHORIZED');
  });

  it('mantém hierarquia organizacional, códigos únicos e histórico de reclassificação', async () => {
    const matriz = await post(`${PREFIXO}/organizations`, {
      code: 'ORG-MATRIZ', name: 'Matriz Empresa A',
    });
    expect(matriz.statusCode).toBe(201);
    expect(matriz.json()).toEqual(expect.objectContaining({
      code: 'ORG-MATRIZ', name: 'Matriz Empresa A', tenantId: tenantA,
    }));
    expect(typeof matriz.json().createdAt).toBe('string');
    expect(matriz.json()).not.toHaveProperty('email');

    const filial = await post(`${PREFIXO}/organizations`, {
      code: 'ORG-FILIAL', name: 'Filial Empresa A', parentId: matriz.json().id,
    });
    expect(filial.statusCode).toBe(201);
    const duplicado = await post(`${PREFIXO}/organizations`, {
      code: 'ORG-MATRIZ', name: 'Código repetido',
    });
    expect(duplicado.statusCode).toBe(409);
    expect(duplicado.json().error.code).toBe('CODE_CONFLICT');

    const centro = await post(`${PREFIXO}/cost-centers`, { code: 'CC-01', name: 'Produção' });
    expect(centro.statusCode).toBe(201);
    const subCentro = await post(`${PREFIXO}/cost-centers`, {
      code: 'CC-02', name: 'Produção II', parentId: centro.json().id,
    });
    expect(subCentro.json()).toEqual(expect.objectContaining({
      code: 'CC-02', parentId: centro.json().id,
    }));
    const paiAusente = await post(`${PREFIXO}/departments`, {
      code: 'DEP-PAI-AUSENTE', name: 'Departamento órfão', parentId: uuidv7(),
    });
    expect(paiAusente.statusCode).toBe(404);
    const depto = await post(`${PREFIXO}/departments`, {
      code: 'DEP-01', name: 'Financeiro', parentId: centro.json().id,
    });
    expect(depto.statusCode).toBe(404);
    const deptoValido = await post(`${PREFIXO}/departments`, {
      code: 'DEP-01', name: 'Financeiro',
    });
    expect(deptoValido.statusCode).toBe(201);

    const conta = await criarConta({ code: 'CTA-1000', name: 'Caixa', type: 'asset' });
    const reclassificacao = await post(`${PREFIXO}/accounts/${conta.id}/reclassify`, {
      newCode: 'CTA-1001', actor: 'contador-a',
    });
    expect(reclassificacao.statusCode).toBe(200);
    expect(reclassificacao.json()).toEqual(expect.objectContaining({
      accountId: conta.id, oldCode: 'CTA-1000', newCode: 'CTA-1001',
      actor: 'contador-a',
    }));
    expect(reclassificacao.json().validFrom).toBeTruthy();
    expect(reclassificacao.json().validTo).toBeTruthy();

    const historico = await withTenant(tenantA, (tx) => tx.select()
      .from(accountReclassifications)
      .where(eq(accountReclassifications.accountId, conta.id)));
    expect(historico).toHaveLength(1);
    expect(historico[0]).toEqual(expect.objectContaining({
      oldCode: 'CTA-1000', newCode: 'CTA-1001', actor: 'contador-a',
    }));

    const contas = (await get(`${PREFIXO}/accounts`)).json() as Array<{
      id: string; code: string; validFrom: string; validTo: string | null;
    }>;
    const atual = contas.find((item) => item.id === conta.id);
    expect(atual?.code).toBe('CTA-1001');
    expect(atual?.validFrom).toBeTruthy();

    // Ciclo: A → B → A é detectado ao tentar pendurar um novo filho em A.
    const contaA = await criarConta({ code: 'CTA-CICLO-A', name: 'Ciclo A', type: 'asset' });
    const contaB = await criarConta({
      code: 'CTA-CICLO-B', name: 'Ciclo B', type: 'asset', parentId: contaA.id,
    });
    await withTenant(tenantA, async (tx) => {
      await tx.update(accounts)
        .set({ parentId: contaB.id })
        .where(and(eq(accounts.tenantId, tenantA), eq(accounts.id, contaA.id)));
    });
    const ciclo = await post(`${PREFIXO}/accounts`, {
      code: 'CTA-CICLO-FILHO', name: 'Filho do ciclo', type: 'asset', parentId: contaA.id,
    });
    expect(ciclo.statusCode).toBe(400);
    expect(ciclo.json().error.code).toBe('INVALID_STATE');
  });

  it('grava lançamento balanceado e rejeita desbalanceado sem linha nem evento órfão', async () => {
    const devedor = await criarConta({ code: 'CTA-DEB-01', name: 'Banco', type: 'asset' });
    const credor = await criarConta({ code: 'CTA-CRE-01', name: 'Receita', type: 'revenue' });
    const linhasAntes = (await linhasDoDiario()).length;
    const eventosAntes = (await eventosDoDominio()).length;

    const desbalanceado = await post(`${PREFIXO}/journal-entries`, {
      description: 'Lançamento desbalanceado',
      lines: [
        { accountId: devedor.id, debitCents: 10_000, creditCents: 0 },
        { accountId: credor.id, debitCents: 0, creditCents: 5_000 },
      ],
    });
    expect(desbalanceado.statusCode).toBe(400);
    expect(desbalanceado.json().error.code).toBe('ENTRY_UNBALANCED');
    expect((await linhasDoDiario())).toHaveLength(linhasAntes);
    expect((await eventosDoDominio())).toHaveLength(eventosAntes);

    const balanceado = await criarLancamento({
      description: 'Receita de serviços balanceada',
      lines: [
        { accountId: devedor.id, debitCents: 10_000, creditCents: 0 },
        { accountId: credor.id, debitCents: 0, creditCents: 10_000 },
      ],
    });
    expect(balanceado).toEqual(expect.objectContaining({
      status: 'posted', totalDebitCents: 10_000, totalCreditCents: 10_000,
    }));
    expect(balanceado).not.toHaveProperty('lines');
    expect((await linhasDoDiario())).toHaveLength(linhasAntes + 2);
    expect((await eventosDoDominio())).toHaveLength(eventosAntes + 1);
  });

  it('estorna sem alterar o original e mantém lançamentos e linhas append-only', async () => {
    const contaA = await criarConta({ code: 'CTA-EST-01', name: 'Banco estorno', type: 'asset' });
    const contaB = await criarConta({ code: 'CTA-EST-02', name: 'Receita estorno', type: 'revenue' });
    const original = await criarLancamento({
      description: 'Venda a estornar',
      lines: [
        { accountId: contaA.id, debitCents: 4_500, creditCents: 0 },
        { accountId: contaB.id, debitCents: 0, creditCents: 4_500 },
      ],
    });
    const resposta = await post(`${PREFIXO}/journal-entries/${original.id}/reverse`, {
      actor: 'auditor-a',
    });
    expect(resposta.statusCode).toBe(201);
    const estorno = resposta.json() as typeof original & { reversesEntryId: string };
    expect(estorno.reversesEntryId).toBe(original.id);
    expect(estorno.totalDebitCents).toBe(4_500);
    expect(estorno.totalCreditCents).toBe(4_500);

    const originais = await withTenant(tenantA, (tx) => tx.select().from(journalEntries)
      .where(eq(journalEntries.id, original.id)));
    expect(originais[0]).toEqual(expect.objectContaining({
      description: 'Venda a estornar', status: 'posted', reversesEntryId: null,
    }));
    const linhasEstorno = (await linhasDoDiario())
      .filter((linha) => linha.journalEntryId === estorno.id);
    expect(linhasEstorno).toHaveLength(2);
    expect(linhasEstorno.map((linha) => linha.debitCents)).toContain(4_500);

    await expect(withTenant(tenantA, async (tx) => {
      await tx.update(journalEntries).set({ description: 'Alterado' })
        .where(eq(journalEntries.id, original.id));
    })).rejects.toThrow();
    await expect(withTenant(tenantA, async (tx) => {
      await tx.delete(journalLines).where(eq(journalLines.journalEntryId, original.id));
    })).rejects.toThrow();
  });

  it('bloqueia lançamento retroativo após o fechamento sem alterar saldos', async () => {
    const contaA = await criarConta({ code: 'CTA-PER-01', name: 'Banco período', type: 'asset' });
    const contaB = await criarConta({ code: 'CTA-PER-02', name: 'Receita período', type: 'revenue' });
    const periodo = await criarPeriodo({
      code: 'PER-FECHADO',
      startsAt: new Date(Date.now() - 3 * DIA).toISOString(),
      endsAt: new Date(Date.now() - DIA).toISOString(),
    });
    const fechamento = await post(`${PREFIXO}/periods/${periodo.id}/close`, {});
    expect(fechamento.statusCode).toBe(200);

    const linhasAntes = (await linhasDoDiario()).length;
    const eventosAntes = (await eventosDoDominio()).length;
    const balancoAntes = (await get(`${PREFIXO}/reports/balance-sheet`)).json() as {
      totalDebitCents: number; totalCreditCents: number;
    };
    const retroativo = await post(`${PREFIXO}/journal-entries`, {
      entryDate: new Date(Date.now() - 2 * DIA).toISOString(),
      description: 'Lançamento retroativo negado',
      lines: [
        { accountId: contaA.id, debitCents: 7_000, creditCents: 0 },
        { accountId: contaB.id, debitCents: 0, creditCents: 7_000 },
      ],
    });
    expect(retroativo.statusCode).toBe(400);
    expect(retroativo.json().error.code).toBe('PERIOD_CLOSED');
    expect(await linhasDoDiario()).toHaveLength(linhasAntes);
    expect(await eventosDoDominio()).toHaveLength(eventosAntes);
    const balancoDepois = (await get(`${PREFIXO}/reports/balance-sheet`)).json() as {
      totalDebitCents: number; totalCreditCents: number;
    };
    expect(balancoDepois.totalDebitCents).toBe(balancoAntes.totalDebitCents);
    expect(balancoDepois.totalCreditCents).toBe(balancoAntes.totalCreditCents);
  });

  it('impede saldo negativo e transfere estoque na mesma transação', async () => {
    const item = await post(`${PREFIXO}/inventory-items`, {
      sku: 'ITEM-INV-01', description: 'Parafuso', unitCostCents: 125,
    });
    expect(item.statusCode).toBe(201);
    const origem = await post(`${PREFIXO}/inventory-locations`, {
      code: 'LOC-ORIGEM', description: 'Almoxarifado central',
    });
    const destino = await post(`${PREFIXO}/inventory-locations`, {
      code: 'LOC-DESTINO', description: 'Filial',
    });
    expect(origem.statusCode).toBe(201);
    expect(destino.statusCode).toBe(201);

    const semSaldo = await post(`${PREFIXO}/inventory-movements`, {
      itemId: item.json().id, locationId: origem.json().id, kind: 'exit', quantity: 1,
    });
    expect(semSaldo.statusCode).toBe(400);
    expect(semSaldo.json().error.code).toBe('INSUFFICIENT_STOCK');

    const entrada = await post(`${PREFIXO}/inventory-movements`, {
      itemId: item.json().id, locationId: origem.json().id, kind: 'entry', quantity: 10,
    });
    expect(entrada.statusCode).toBe(201);
    expect(entrada.json()).toEqual(expect.objectContaining({
      kind: 'entry', quantity: 10, balanceAfter: 10,
    }));

    const transferencia = await post(`${PREFIXO}/inventory-movements`, {
      itemId: item.json().id, locationId: origem.json().id,
      destinationLocationId: destino.json().id, kind: 'transfer', quantity: 4,
      note: 'Repasse entre unidades',
    });
    expect(transferencia.statusCode).toBe(201);
    expect(transferencia.json()).toEqual(expect.objectContaining({
      kind: 'transfer', quantity: 4, balanceAfter: 6,
    }));

    const saldos = (await get(`${PREFIXO}/inventory-balances`)).json() as Array<{
      itemId: string; locationId: string; quantityOnHand: number;
    }>;
    expect(saldos.find((saldo) => saldo.locationId === origem.json().id)?.quantityOnHand).toBe(6);
    expect(saldos.find((saldo) => saldo.locationId === destino.json().id)?.quantityOnHand).toBe(4);
    expect(saldos.every((saldo) => saldo.quantityOnHand >= 0)).toBe(true);

    const transferenciaNegada = await post(`${PREFIXO}/inventory-movements`, {
      itemId: item.json().id, locationId: origem.json().id,
      destinationLocationId: destino.json().id, kind: 'transfer', quantity: 100,
    });
    expect(transferenciaNegada.statusCode).toBe(400);
    expect(transferenciaNegada.json().error.code).toBe('INSUFFICIENT_STOCK');
    const saldosDepois = (await get(`${PREFIXO}/inventory-balances`)).json() as Array<{
      locationId: string; quantityOnHand: number;
    }>;
    expect(saldosDepois).toEqual(saldos);
    const movimentos = await withTenant(tenantA, (tx) => tx.select().from(inventoryMovements));
    expect(movimentos).toHaveLength(2);
  });

  it('concilia extrato, exige revisão humana na divergência e registra eventos', async () => {
    const contaA = await criarConta({ code: 'CTA-CON-01', name: 'Banco conciliação', type: 'asset' });
    const contaB = await criarConta({ code: 'CTA-CON-02', name: 'Receita conciliação', type: 'revenue' });
    const lancamento = await criarLancamento({
      description: 'Receita para conciliação',
      lines: [
        { accountId: contaA.id, debitCents: 10_000, creditCents: 0 },
        { accountId: contaB.id, debitCents: 0, creditCents: 10_000 },
      ],
    });
    const linhas = (await linhasDoDiario())
      .filter((linha) => linha.journalEntryId === lancamento.id);
    const linhaDebito = linhas.find((linha) => linha.debitCents === 10_000)!;

    const extratoExato = await post(`${PREFIXO}/statement-lines`, {
      statementDate: new Date().toISOString(),
      description: 'Depósito identificado',
      amountCents: 10_000,
      externalReference: 'EXT-EXATO-01',
    });
    expect(extratoExato.statusCode).toBe(201);
    expect(extratoExato.json()).toEqual(expect.objectContaining({
      amountCents: 10_000, reconciled: false,
    }));
    const igual = await post(`${PREFIXO}/reconciliations`, {
      statementLineId: extratoExato.json().id, journalLineId: linhaDebito.id,
    });
    expect(igual.statusCode).toBe(201);
    expect(igual.json()).toEqual(expect.objectContaining({
      status: 'matched', differenceCents: 0,
    }));

    const extratoDivergente = await post(`${PREFIXO}/statement-lines`, {
      statementDate: new Date().toISOString(),
      description: 'Depósito com tarifa',
      amountCents: 9_700,
      externalReference: 'EXT-DIVERGENTE-01',
    });
    expect(extratoDivergente.statusCode).toBe(201);
    const divergente = await post(`${PREFIXO}/reconciliations`, {
      statementLineId: extratoDivergente.json().id, journalLineId: linhaDebito.id,
    });
    expect(divergente.statusCode).toBe(201);
    expect(divergente.json()).toEqual(expect.objectContaining({
      status: 'divergent', differenceCents: 300,
    }));

    const revisao = await post(`${PREFIXO}/reconciliations/${divergente.json().id}/review`, {
      actor: 'analista-a', note: 'Tarifa confirmada com o banco.',
    });
    expect(revisao.statusCode).toBe(200);
    expect(revisao.json()).toEqual(expect.objectContaining({
      id: divergente.json().id, status: 'reviewed', differenceCents: 300,
      reviewedBy: 'analista-a',
    }));
    expect(revisao.json().reviewedAt).toBeTruthy();

    const linhasExtrato = await withTenant(tenantA, (tx) => tx.select().from(statementLines));
    expect(linhasExtrato.every((linha) => linha.reconciled)).toBe(true);
    const registros = await withTenant(tenantA, (tx) => tx.select().from(reconciliations));
    expect(registros.map((registro) => registro.status).sort()).toEqual(['matched', 'reviewed']);
    const eventos = await eventosDoDominio();
    expect(eventos.some((evento) => evento.type === 'reviewed')).toBe(true);
  });

  it('deriva balanço, DRE e fluxo de caixa somente dos lançamentos do tenant', async () => {
    const periodo = await criarPeriodo({
      code: 'PER-RELATORIOS',
      startsAt: new Date(Date.now() - DIA).toISOString(),
      endsAt: new Date(Date.now() + DIA).toISOString(),
    });
    const caixa = await criarConta({ code: 'REL-CAIXA', name: 'Caixa relatório', type: 'asset' });
    const receita = await criarConta({ code: 'REL-RECEITA', name: 'Receita relatório', type: 'revenue' });
    const despesa = await criarConta({ code: 'REL-DESPESA', name: 'Despesa relatório', type: 'expense' });

    await criarLancamento({
      description: 'Venda do período',
      periodId: periodo.id,
      lines: [
        { accountId: caixa.id, debitCents: 100_000, creditCents: 0 },
        { accountId: receita.id, debitCents: 0, creditCents: 100_000 },
      ],
    });
    await criarLancamento({
      description: 'Pagamento do período',
      periodId: periodo.id,
      lines: [
        { accountId: despesa.id, debitCents: 30_000, creditCents: 0 },
        { accountId: caixa.id, debitCents: 0, creditCents: 30_000 },
      ],
    });

    const balanco = (await get(`${PREFIXO}/reports/balance-sheet?periodId=${periodo.id}`)).json() as {
      periodId: string; totalDebitCents: number; totalCreditCents: number;
      accounts: Array<{ accountId: string; code: string; name: string; balanceCents: number }>;
      generatedAt: string;
    };
    expect(balanco.periodId).toBe(periodo.id);
    expect(balanco.totalDebitCents).toBe(130_000);
    expect(balanco.totalCreditCents).toBe(130_000);
    expect(balanco.accounts).toEqual(expect.arrayContaining([
      expect.objectContaining({ accountId: caixa.id, balanceCents: 70_000 }),
      expect.objectContaining({ accountId: receita.id, balanceCents: -100_000 }),
      expect.objectContaining({ accountId: despesa.id, balanceCents: 30_000 }),
    ]));
    expect(balanco.generatedAt).toBeTruthy();

    const dre = (await get(`${PREFIXO}/reports/income-statement?periodId=${periodo.id}`)).json();
    expect(dre).toEqual(expect.objectContaining({
      periodId: periodo.id, revenuesCents: 100_000,
      expensesCents: 30_000, resultCents: 70_000,
    }));
    const fluxo = (await get(`${PREFIXO}/reports/cash-flow?periodId=${periodo.id}`)).json();
    expect(fluxo).toEqual(expect.objectContaining({
      periodId: periodo.id, inflowsCents: 100_000,
      outflowsCents: 30_000, netCents: 70_000,
    }));

    const dreB = (await get(
      `${PREFIXO}/reports/income-statement?periodId=${periodo.id}`, tokenB,
    )).json();
    expect(dreB).toEqual(expect.objectContaining({
      revenuesCents: 0, expensesCents: 0, resultCents: 0,
    }));
  });

  it('fecha período com email.send, idempotência e falha do Core sem mudar status', async () => {
    const periodo = await criarPeriodo({
      code: 'PER-EMAIL-01',
      startsAt: new Date(Date.now() - DIA).toISOString(),
      endsAt: new Date(Date.now() + DIA).toISOString(),
    });
    const antes = (await execucoesEmail()).length;
    const fechado = await post(`${PREFIXO}/periods/${periodo.id}/close`, {});
    expect(fechado.statusCode).toBe(200);
    const corpo = fechado.json() as {
      id: string; closedAt: string;
      notifications: Array<{
        executionId: string; traceId: string; connectorVersion: string; idempotencyKey: string;
      }>;
    };
    expect(corpo.closedAt).toBeTruthy();
    expect(corpo.notifications).toHaveLength(1);
    expect(corpo.notifications[0]).toEqual(expect.objectContaining({
      idempotencyKey: `iavendai-periodo-${periodo.id}-close`,
    }));
    expect(corpo.notifications[0]?.executionId).toBeTruthy();
    expect(corpo.notifications[0]?.traceId).toBeTruthy();
    expect(corpo.notifications[0]?.connectorVersion).toBeTruthy();

    const eventos = await withTenant(tenantA, (tx) => tx.select().from(emailOutbox)
      .where(eq(emailOutbox.idempotencyKey, `iavendai-periodo-${periodo.id}-close`)));
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toEqual(expect.objectContaining({
      status: 'publicado', executionId: corpo.notifications[0]?.executionId,
    }));

    const execucoes = await execucoesEmail();
    expect(execucoes).toHaveLength(antes + 1);
    const execucao = execucoes.find(
      (item) => item.idempotencyKey === `iavendai-periodo-${periodo.id}-close`,
    );
    expect(execucao).toBeTruthy();
    expect(corpo.notifications[0]?.executionId).toBe(execucao!.id);

    const repetida = await post(`${PREFIXO}/periods/${periodo.id}/close`, {});
    expect(repetida.statusCode).toBe(200);
    expect((repetida.json() as { closedAt: string }).closedAt).toBe(corpo.closedAt);
    expect((repetida.json() as { notifications: unknown[] }).notifications).toHaveLength(1);
    expect(await execucoesEmail()).toHaveLength(antes + 1);

    const periodoFalha = await criarPeriodo({
      code: 'PER-EMAIL-FALHA',
      startsAt: new Date(Date.now() - DIA).toISOString(),
      endsAt: new Date(Date.now() + DIA).toISOString(),
    });
    const antesFalha = (await execucoesEmail()).length;
    const fetchOriginal = globalThis.fetch.bind(globalThis);
    const spy = vi.spyOn(globalThis, 'fetch');
    spy.mockImplementation((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string'
        ? input
        : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/api/v1/services/execute')) {
        return new Response('', { status: 503 });
      }
      return fetchOriginal(input, init);
    }) as typeof fetch);
    let falha;
    try {
      falha = await post(`${PREFIXO}/periods/${periodoFalha.id}/close`, {});
    } finally {
      spy.mockRestore();
    }
    expect(falha!.statusCode).toBe(503);
    expect(falha!.json().error.code).toBe('CONNECTOR_UNAVAILABLE');
    const aindaAberto = await withTenant(tenantA, (tx) => tx.select().from(periods)
      .where(eq(periods.id, periodoFalha.id)));
    expect(aindaAberto[0]?.closedAt).toBeNull();
    const notificacoesFalha = await withTenant(tenantA, (tx) => tx.select()
      .from(notifications).where(eq(notifications.periodId, periodoFalha.id)));
    expect(notificacoesFalha).toEqual([]);
    expect(await execucoesEmail()).toHaveLength(antesFalha);
  });

  it('nega fiscal.document_process e payment.charge antes de validar corpo', async () => {
    const periodo = await criarPeriodo({
      code: 'PER-FAIL-CLOSED',
      startsAt: new Date(Date.now() - DIA).toISOString(),
      endsAt: new Date(Date.now() + DIA).toISOString(),
    });
    const execucoesAntes = await todasExecucoes();

    const fiscal = await post(`${PREFIXO}/fiscal-documents`, {
      fiscalApiKey: 'segredo', bankToken: 'segredo', providerToken: 'segredo',
      amountCents: 'nao-é-número',
    });
    expect(fiscal.statusCode).toBe(403);
    expect(fiscal.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(fiscal.json().error.message).toContain('homologação');
    expect(fiscal.json().error.details).toEqual(expect.objectContaining({
      capability: 'fiscal.document_process',
    }));

    const cobranca = await post(`${PREFIXO}/payments/charge`, {
      cardNumber: '4111111111111111', apiKey: 'segredo', password: 'segredo',
      amountCents: 'nao-é-número',
    });
    expect(cobranca.statusCode).toBe(403);
    expect(cobranca.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(cobranca.json().error.message).toContain('homologação');
    expect(cobranca.json().error.details).toEqual(expect.objectContaining({
      capability: 'payment.charge',
    }));

    const depois = await withTenant(tenantA, (tx) => tx.select().from(periods)
      .where(eq(periods.id, periodo.id)));
    expect(depois[0]?.closedAt).toBeNull();
    expect(await todasExecucoes()).toHaveLength(execucoesAntes.length);
    expect(await execucoesNaoHomologadas()).toEqual([]);
  });

  it('isolada tenants A e B sem deduzir dados entre empresas', async () => {
    const organizacaoA = await post(`${PREFIXO}/organizations`, {
      code: 'ISOLAMENTO-A', name: 'Somente Empresa A',
    });
    expect(organizacaoA.statusCode).toBe(201);
    const listaB = await get(`${PREFIXO}/organizations`, tokenB);
    expect(listaB.statusCode).toBe(200);
    expect(listaB.json()).toEqual([]);

    const contaA = await criarConta({
      code: 'ISOLAMENTO-CTA', name: 'Conta da Empresa A', type: 'asset',
    });
    const lancamentoCruzado = await post(`${PREFIXO}/journal-entries`, {
      description: 'Tentativa cross-tenant',
      lines: [
        { accountId: contaA.id, debitCents: 100, creditCents: 0 },
        { accountId: uuidv7(), debitCents: 0, creditCents: 100 },
      ],
    }, tokenB);
    expect(lancamentoCruzado.statusCode).toBe(404);

    // Sem contexto de tenant a política fail-closed devolve zero linhas —
    // mesmo para a role de runtime e mesmo com RLS FORCE.
    const semContexto = new Pool({
      connectionString: 'postgres://iavendai_app:dev@127.0.0.1:55432/aplicom_iavendai',
      max: 1,
    });
    try {
      const { rows: politicas } = await semContexto.query<{
        relrowsecurity: boolean; relforcerowsecurity: boolean;
      }>("SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'organizations'");
      expect(politicas[0]).toEqual(expect.objectContaining({
        relrowsecurity: true, relforcerowsecurity: true,
      }));
      const { rows } = await semContexto.query<{ total: number }>(
        'SELECT count(*)::int AS total FROM organizations',
      );
      expect(rows[0]?.total).toBe(0);
    } finally {
      await semContexto.end();
    }
  });

  it('rejeita campos de credencial, não inventa integrações e executa somente email.send', async () => {
    const tentativas = [
      {
        url: `${PREFIXO}/organizations`,
        payload: { code: 'SEG-01', name: 'Organização', fiscalApiKey: 'nao-aceito' },
      },
      {
        url: `${PREFIXO}/accounts`,
        payload: {
          code: 'SEG-02', name: 'Conta', type: 'asset', bankToken: 'nao-aceito',
        },
      },
      {
        url: `${PREFIXO}/inventory-items`,
        payload: {
          sku: 'SEG-03', description: 'Item', unitCostCents: 100,
          apiKey: 'nao-aceito',
        },
      },
      {
        url: `${PREFIXO}/inventory-locations`,
        payload: { code: 'SEG-04', description: 'Local', webhookUrl: 'nao-aceito' },
      },
      {
        url: `${PREFIXO}/statement-lines`,
        payload: {
          statementDate: new Date().toISOString(), description: 'Extrato',
          amountCents: 100, externalReference: 'SEG-05', cardNumber: '4111111111111111',
        },
      },
      {
        url: `${PREFIXO}/periods`,
        payload: {
          code: 'SEG-06', startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + DIA).toISOString(),
          secret: 'nao-aceito',
        },
      },
    ];
    for (const tentativa of tentativas) {
      const resposta = await post(tentativa.url, tentativa.payload);
      expect(resposta.statusCode).toBe(400);
      expect(resposta.json().error.code).toBe('INVALID_REQUEST');
    }

    // O Core não expõe extrato e o IAVENDAI não cria webhook de fornecedor.
    for (const url of [`${PREFIXO}/webhooks`, `${PREFIXO}/statements/import`, `${PREFIXO}/payments/webhook`]) {
      const resposta = await post(url, {});
      expect(resposta.statusCode).toBe(404);
      expect(resposta.json().error.code).toBe('NOT_FOUND');
    }

    const codigos = (await todasExecucoes()).map((item) => item.capabilityCode);
    expect(codigos.length).toBeGreaterThan(0);
    expect(codigos.every((codigo) => codigo === 'email.send')).toBe(true);
    expect(await execucoesNaoHomologadas()).toEqual([]);
    expect(capacidadeExecutavel('fiscal.document_process')).toBe(false);
    expect(capacidadeExecutavel('payment.charge')).toBe(false);

    // A relação com CLASSIXPAY é apenas metadado/capacidade via Core.
    const dependencias = dependenciasDe('APLICOM_IAVENDAI');
    expect(dependencias.some((item) => item.destino === 'APLICOM_CLASSIXPAY'
      && item.via === 'core')).toBe(true);
    expect(dependencias.every((item) => item.via === 'core' || item.via === 'metadado')).toBe(true);

    const pool = new Pool({
      connectionString: process.env.IAVENDAI_DATABASE_ADMIN_URL, max: 1,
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
