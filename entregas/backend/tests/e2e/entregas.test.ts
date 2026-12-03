import {
  capacidadeExecutavel, dependenciasDe,
} from '@aplicom/base';
import { and, eq, inArray } from 'drizzle-orm';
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
import { deliveries, emailOutbox, notifications } from '../../src/db/schema.js';
import { app as entregasApp } from '../../src/server/app.js';
import { resetEntregasDb } from '../helpers/db.js';

type Seed = Awaited<ReturnType<typeof seedFase1>>;

let s: Seed;
let tokenA: string;
let tokenB: string;
let tenantA: string;
let tenantB: string;
let clientId: string;
let clientSecret: string;
let sequencia = 0;
let hora = 0;

const PREFIXO = '/api/v1/entregas';
const DIA = 86_400_000;

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

function post(url: string, payload: unknown = {}, token = tokenA) {
  return entregasApp.inject({ method: 'POST', url, headers: auth(token), payload });
}

function get(url: string, token = tokenA) {
  return entregasApp.inject({ method: 'GET', url, headers: auth(token) });
}

function unico(): string {
  sequencia += 1;
  return `T${Date.now().toString(36).toUpperCase()}${sequencia}`;
}

function janela(): { startsAt: string; endsAt: string } {
  hora += 2;
  const inicio = new Date(Date.now() + hora * 3_600_000);
  const fim = new Date(inicio.getTime() + 3_600_000);
  return { startsAt: inicio.toISOString(), endsAt: fim.toISOString() };
}

async function garantirAcessoNoCore(appIdDoSeed?: string) {
  const [app] = await adminDb.select().from(apps)
    .where(appIdDoSeed ? eq(apps.id, appIdDoSeed) : eq(apps.code, 'APLICOM_ENTREGAS'))
    .limit(1);
  if (!app) throw new Error('App APLICOM_ENTREGAS ausente no seed do Core.');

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

async function criarZona(token = tokenA) {
  const resposta = await post(`${PREFIXO}/zones`, {
    code: `ZONA-${unico()}`, name: 'Centro', cepPrefix: '013',
  }, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; code: string };
}

async function criarOpcao(token = tokenA) {
  const resposta = await post(`${PREFIXO}/delivery-options`, {
    code: `OPC-${unico()}`, description: 'Entrega no mesmo dia', amountCents: 1_500,
  }, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string };
}

let placas = 0;

function placaUnica(): string {
  placas += 1;
  const parte = String(placas).padStart(3, '0');
  return `ABC${parte[0]}A${parte.slice(1)}`;
}

async function criarVeiculo(placa?: string, token = tokenA) {
  const resposta = await post(`${PREFIXO}/vehicles`, {
    code: `VEI-${unico()}`, plate: placa ?? placaUnica(), model: 'Van', capacityKg: 500,
  }, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; plate: string };
}

async function criarEntregador(token = tokenA) {
  const resposta = await post(`${PREFIXO}/drivers`, {
    code: `MOT-${unico()}`, name: 'Entregador de teste',
  }, token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string };
}

async function criarRota(opcoes: { veiculoId?: string; motoristaId?: string; token?: string } = {}) {
  const veiculoId = opcoes.veiculoId ?? (await criarVeiculo(undefined, opcoes.token)).id;
  const motoristaId = opcoes.motoristaId ?? (await criarEntregador(opcoes.token)).id;
  const resposta = await post(`${PREFIXO}/routes`, {
    code: `ROTA-${unico()}`, vehicleId: veiculoId, driverId: motoristaId, ...janela(),
  }, opcoes.token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; code: string };
}

async function criarEntrega(opcoes: { zoneId?: string; optionId?: string; token?: string } = {}) {
  const zonaId = opcoes.zoneId ?? (await criarZona(opcoes.token)).id;
  const deliveryOptionId = opcoes.optionId ?? (await criarOpcao(opcoes.token)).id;
  const inicio = new Date();
  const resposta = await post(`${PREFIXO}/deliveries`, {
    idempotencyKey: `ent-${unico()}`,
    reference: `pedido-opaco-${unico()}`,
    zoneId: zonaId, deliveryOptionId,
    recipientName: 'Destinatário de teste',
    address: 'Rua de teste, 100',
    cep: '01310-100',
    scheduledFrom: inicio.toISOString(),
    scheduledTo: new Date(inicio.getTime() + DIA).toISOString(),
  }, opcoes.token);
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; deliveryNumber: string; status: string };
}

async function prepararRotaComEntrega() {
  const rota = await criarRota();
  const entrega = await criarEntrega();
  const atribuicao = await post(`${PREFIXO}/deliveries/${entrega.id}/assign`, {
    routeId: rota.id, position: 1,
  });
  expect(atribuicao.statusCode).toBe(200);
  return {
    rota,
    entrega: atribuicao.json() as typeof entrega,
    atribuicao: atribuicao.json(),
  };
}

function todasExecucoes() {
  return adminDb.select().from(executions);
}

async function execucoesEmail() {
  return (await todasExecucoes()).filter((item) => item.capabilityCode === 'email.send');
}

async function execucoesNaoHomologadas() {
  const todas = await todasExecucoes();
  return todas.filter((item) => {
    const codigo = item.capabilityCode ?? '';
    return codigo.startsWith('shipping.') || codigo.startsWith('tracking.')
      || codigo.includes('quote') || codigo.includes('track');
  });
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();
  tenantA = s.empresaA.id;
  tenantB = s.empresaB.id;
  clientId = s.entregasClientId ?? 'entregas.empresa-a';
  clientSecret = s.entregasClientSecret ?? 'segredo-teste';
  await garantirAcessoNoCore(s.entregas?.id);

  tokenA = emitirToken({
    subjectType: 'user', subjectId: s.usuario.id,
    appId: 'APLICOM_ENTREGAS', tenantId: tenantA, scope: 'full',
  });
  tokenB = emitirToken({
    subjectType: 'user', subjectId: uuidv7(),
    appId: 'APLICOM_ENTREGAS', tenantId: tenantB, scope: 'full',
  });

  await coreApp.listen({ host: '127.0.0.1', port: 55_469 });
  await entregasApp.listen({ host: '127.0.0.1', port: 3010 });
  await resetEntregasDb();
  limparCacheToken();
});

afterAll(async () => {
  await entregasApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('APLICOM ENTREGAS — fatia vertical com Core real', () => {
  it('expõe health sem token e recusa tokens sem pessoa autenticada', async () => {
    const health = await entregasApp.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'APLICOM ENTREGAS' });

    const semToken = await entregasApp.inject({
      method: 'GET', url: `${PREFIXO}/deliveries`,
    });
    expect(semToken.statusCode).toBe(401);
    expect(semToken.json().error.code).toBe('UNAUTHORIZED');
    expect(typeof semToken.json().trace_id).toBe('string');

    const maquina = await coreApp.inject({
      method: 'POST', url: '/api/v1/auth/token',
      payload: {
        grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret,
      },
    });
    expect(maquina.statusCode).toBe(200);
    const comMaquina = await get(`${PREFIXO}/deliveries`, maquina.json().access_token);
    expect(comMaquina.statusCode).toBe(401);
  });

  it('mantém cobertura local, códigos únicos, CEP e placa sem serviço externo', async () => {
    const zona = await criarZona();
    const duplicada = await post(`${PREFIXO}/zones`, {
      code: zona.code, name: 'Duplicada', cepPrefix: '013',
    });
    expect(duplicada.statusCode).toBe(409);
    expect(duplicada.json().error.code).toBe('CODE_CONFLICT');

    const opcao = await criarOpcao();
    const fora = await post(`${PREFIXO}/deliveries`, {
      idempotencyKey: `ent-${unico()}`,
      zoneId: zona.id, deliveryOptionId: opcao.id,
      recipientName: 'Destinatário', address: 'Rua fora da zona, 10',
      cep: '99999-999',
      scheduledFrom: new Date().toISOString(),
      scheduledTo: new Date(Date.now() + DIA).toISOString(),
    });
    expect(fora.statusCode).toBe(400);
    expect(fora.json().error.code).toBe('INVALID_REQUEST');

    const legada = await criarVeiculo('ABC1234');
    expect(legada.plate).toBe('ABC1C34');

    const nativa = await criarVeiculo('XYZ9K12');
    expect(nativa.plate).toBe('XYZ9K12');

    const invalida = await post(`${PREFIXO}/vehicles`, {
      code: `VEI-${unico()}`, plate: 'PLACA?', capacityKg: 100,
    });
    expect(invalida.statusCode).toBe(400);
    expect(invalida.json().error.code).toBe('INVALID_REQUEST');

    const repetida = await post(`${PREFIXO}/vehicles`, {
      code: `VEI-${unico()}`, plate: 'ABC-1C-34', capacityKg: 100,
    });
    expect(repetida.statusCode).toBe(409);
    expect(repetida.json().error.code).toBe('CODE_CONFLICT');
  });

  it('impede sobreposição de veículo e entregador e libera a rota cancelada', async () => {
    const veiculo = await criarVeiculo();
    const motorista = await criarEntregador();
    const janelaRota = janela();
    const primeira = await post(`${PREFIXO}/routes`, {
      code: `ROTA-${unico()}`, vehicleId: veiculo.id, driverId: motorista.id, ...janelaRota,
    });
    expect(primeira.statusCode).toBe(201);

    const sobreposta = await post(`${PREFIXO}/routes`, {
      code: `ROTA-${unico()}`, vehicleId: veiculo.id, driverId: motorista.id,
      startsAt: janelaRota.startsAt, endsAt: janelaRota.endsAt,
    });
    expect(sobreposta.statusCode).toBe(409);
    expect(sobreposta.json().error.code).toBe('ROUTE_CONFLICT');

    const cancelada = await post(`${PREFIXO}/routes/${primeira.json().id}/cancel`, {
      actor: 'gestor',
    });
    expect(cancelada.statusCode).toBe(200);
    expect(cancelada.json().status).toBe('cancelled');

    const nova = await post(`${PREFIXO}/routes`, {
      code: `ROTA-${unico()}`, vehicleId: veiculo.id, driverId: motorista.id, ...janela(),
    });
    expect(nova.statusCode).toBe(201);
  });

  it('cria entrega idempotente sem efeito externo', async () => {
    const zona = await criarZona();
    const opcao = await criarOpcao();
    const chave = `ent-${unico()}`;
    const corpo = {
      idempotencyKey: chave,
      reference: 'pedido-opaco',
      zoneId: zona.id, deliveryOptionId: opcao.id,
      recipientName: 'Destinatário', address: 'Rua de teste, 100',
      cep: '01310-100',
      scheduledFrom: new Date().toISOString(),
      scheduledTo: new Date(Date.now() + DIA).toISOString(),
    };
    const primeira = await post(`${PREFIXO}/deliveries`, corpo);
    expect(primeira.statusCode).toBe(201);
    expect(primeira.json().status).toBe('pending');

    const repeticao = await post(`${PREFIXO}/deliveries`, corpo);
    expect(repeticao.statusCode).toBe(200);
    expect(repeticao.json().id).toBe(primeira.json().id);
    expect(repeticao.json().checkpoints).toHaveLength(1);
    expect(repeticao.json().notifications).toHaveLength(0);
  });

  it('mantém isolamento entre tenants em entregas e frota', async () => {
    const entregaA = await criarEntrega();
    const veiculoB = await criarVeiculo(undefined, tokenB);
    const veiculosA = await get(`${PREFIXO}/vehicles`);
    const veiculosB = await get(`${PREFIXO}/vehicles`, tokenB);
    expect(veiculosA.json().some((item: { id: string }) => item.id === veiculoB.id)).toBe(false);
    expect(veiculosB.json().some((item: { id: string }) => item.id === veiculoB.id)).toBe(true);

    const leituraB = await get(`${PREFIXO}/deliveries/${entregaA.id}`, tokenB);
    expect(leituraB.statusCode).toBe(404);
    expect(leituraB.json().error.code).toBe('NOT_FOUND');
    expect((await get(`${PREFIXO}/deliveries`, tokenB)).json()).toHaveLength(0);
  });

  it('atribui entrega com posição única e bloqueia transição inválida', async () => {
    const { rota, entrega } = await prepararRotaComEntrega();
    expect(entrega.status).toBe('assigned');

    const segundaEntrega = await criarEntrega();
    const posicaoRepetida = await post(`${PREFIXO}/deliveries/${segundaEntrega.id}/assign`, {
      routeId: rota.id, position: 1,
    });
    expect(posicaoRepetida.statusCode).toBe(409);
    expect(posicaoRepetida.json().error.code).toBe('CODE_CONFLICT');

    const iniciada = await post(`${PREFIXO}/routes/${rota.id}/start`);
    expect(iniciada.statusCode).toBe(200);
    const novaAtribuicao = await post(`${PREFIXO}/deliveries/${segundaEntrega.id}/assign`, {
      routeId: rota.id, position: 2,
    });
    expect(novaAtribuicao.statusCode).toBe(400);
    expect(novaAtribuicao.json().error.code).toBe('INVALID_STATE');
  });

  it('registra saída com email.send real e não repete aviso na repetição', async () => {
    const { rota, entrega } = await prepararRotaComEntrega();
    const antes = await execucoesEmail();
    const primeira = await post(`${PREFIXO}/routes/${rota.id}/start`);
    expect(primeira.statusCode).toBe(200);
    expect(primeira.json().status).toBe('in_progress');

    const detalhe = await get(`${PREFIXO}/deliveries/${entrega.id}`);
    expect(detalhe.json().status).toBe('in_transit');
    expect(detalhe.json().notifications).toHaveLength(1);
    expect(detalhe.json().notifications[0].idempotencyKey).toBe(`entregas-saida-${entrega.id}`);
    expect(detalhe.json().notifications[0].executionId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(detalhe.json().notifications[0].traceId).toBeTruthy();
    expect((await execucoesEmail()).length).toBe(antes.length + 1);

    const repeticao = await post(`${PREFIXO}/routes/${rota.id}/start`);
    expect(repeticao.statusCode).toBe(200);
    expect(repeticao.json().replay).toBe(true);
    expect((await execucoesEmail()).length).toBe(antes.length + 1);
  });

  it('conclui com comprovante local e aviso único por email.send', async () => {
    const { rota, entrega } = await prepararRotaComEntrega();
    const start = await post(`${PREFIXO}/routes/${rota.id}/start`);
    expect(start.statusCode).toBe(200);
    const antes = await execucoesEmail();

    const conclusao = await post(`${PREFIXO}/deliveries/${entrega.id}/complete`, {
      recipientName: 'Recebedor', note: 'Entregue na portaria',
      reference: `comprovante-${unico()}`, actor: 'entregador',
    });
    expect(conclusao.statusCode).toBe(200);
    expect(conclusao.json().status).toBe('delivered');
    expect(conclusao.json().proof.reference).toContain('comprovante-');
    expect(conclusao.json().notifications).toHaveLength(2);
    expect(conclusao.json().notifications.some((item: { idempotencyKey: string }) =>
      item.idempotencyKey === `entregas-conclusao-${entrega.id}`)).toBe(true);

    const registros = await withTenant(tenantA, (tx) => tx.select().from(emailOutbox)
      .where(inArray(emailOutbox.idempotencyKey, [
        `entregas-conclusao-${entrega.id}`,
        `entregas-saida-${entrega.id}`,
      ])));
    expect(registros.sort((a, b) => a.idempotencyKey.localeCompare(b.idempotencyKey)))
      .toMatchObject([
        {
          idempotencyKey: `entregas-conclusao-${entrega.id}`,
          aggregateType: 'deliveries', aggregateId: entrega.id,
          evento: 'email.send', status: 'publicado',
        },
        {
          idempotencyKey: `entregas-saida-${entrega.id}`,
          aggregateType: 'deliveries', aggregateId: entrega.id,
          evento: 'email.send', status: 'publicado',
        },
      ]);

    const repeticao = await post(`${PREFIXO}/deliveries/${entrega.id}/complete`, {
      recipientName: 'Recebedor', reference: `comprovante-${unico()}`, actor: 'entregador',
    });
    expect(repeticao.statusCode).toBe(200);
    expect(repeticao.json().replay).toBe(true);
    expect((await execucoesEmail()).length).toBe(antes.length + 1);
  });

  it('cancela entrega atribuída, libera a rota e registra falha sem aviso externo', async () => {
    const { rota, entrega } = await prepararRotaComEntrega();
    const antes = await execucoesEmail();

    const cancelamento = await post(`${PREFIXO}/deliveries/${entrega.id}/cancel`, {
      actor: 'gestor',
    });
    expect(cancelamento.statusCode).toBe(200);
    expect(cancelamento.json().status).toBe('cancelled');
    expect(cancelamento.json().routeId).toBeNull();
    expect((await get(`${PREFIXO}/routes/${rota.id}`)).json().deliveries).toHaveLength(0);

    const outra = await criarEntrega();
    const atribuicao = await post(`${PREFIXO}/deliveries/${outra.id}/assign`, {
      routeId: rota.id, position: 1,
    });
    expect(atribuicao.statusCode).toBe(200);
    const falha = await post(`${PREFIXO}/deliveries/${outra.id}/fail`, {
      actor: 'entregador', reason: 'Endereço inacessível',
    });
    expect(falha.statusCode).toBe(200);
    expect(falha.json().status).toBe('failed');
    expect(falha.json().proof).toBeNull();
    expect((await execucoesEmail()).length).toBe(antes.length);
  });

  it('agrega entregas por status, zona e dia a partir dos registros do tenant', async () => {
    await criarEntrega();
    const from = new Date(Date.now() - DIA).toISOString();
    const to = new Date(Date.now() + DIA).toISOString();
    for (const groupBy of ['status', 'zone', 'day'] as const) {
      const resposta = await get(
        `${PREFIXO}/reports/deliveries?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&groupBy=${groupBy}`,
      );
      expect(resposta.statusCode).toBe(200);
      expect(resposta.json().groupBy).toBe(groupBy);
      expect(resposta.json().deliveryCount).toBeGreaterThan(0);
      expect(resposta.json().groups.length).toBeGreaterThan(0);
    }
  });

  it('nega cotação e rastreio externo antes de validar corpo, sem efeito', async () => {
    const capacidades = ['shipping.quote', 'tracking.query'] as const;
    const rotas = ['/shipping/quotes', '/tracking/queries'];
    const execucoesAntes = (await execucoesNaoHomologadas()).length;
    const entregasAntes = (await get(`${PREFIXO}/deliveries`)).json() as unknown[];
    for (let indice = 0; indice < capacidades.length; indice += 1) {
      expect(capacidadeExecutavel(capacidades[indice])).toBe(false);
      const resposta = await post(`${PREFIXO}${rotas[indice]}`, {
        apiKey: 'chave-falsa',
        providerUrl: 'http://transportadora-falsa.local',
        trackingNumber: 'RASTREIO-FALSO',
        deliveryId: uuidv7(),
      });
      expect(resposta.statusCode).toBe(403);
      expect(resposta.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
      expect(resposta.json().error.details.capability).toBe(capacidades[indice]);
      expect(JSON.stringify(resposta.json())).not.toContain('chave-falsa');
      expect(JSON.stringify(resposta.json())).not.toContain('RASTREIO-FALSO');
    }
    expect((await execucoesNaoHomologadas()).length).toBe(execucoesAntes);
    expect((await get(`${PREFIXO}/deliveries`)).json()).toHaveLength(entregasAntes.length);
  });

  it('rejeita credenciais e registra apenas email.send no Core', async () => {
    const zona = await criarZona();
    const opcao = await criarOpcao();
    const resposta = await post(`${PREFIXO}/deliveries`, {
      idempotencyKey: `ent-${unico()}`,
      zoneId: zona.id, deliveryOptionId: opcao.id,
      recipientName: 'Destinatário', address: 'Rua de teste, 100',
      cep: '01310-100',
      scheduledFrom: new Date().toISOString(),
      scheduledTo: new Date(Date.now() + DIA).toISOString(),
      apiKey: 'chave-falsa',
      webhookUrl: 'http://exemplo.local/hook',
    });
    expect(resposta.statusCode).toBe(400);
    expect(resposta.json().error.code).toBe('INVALID_REQUEST');
    expect(JSON.stringify(resposta.json())).not.toContain('chave-falsa');

    const todas = await todasExecucoes();
    expect(todas.every((item) => item.capabilityCode === 'email.send')).toBe(true);
    expect(await execucoesNaoHomologadas()).toHaveLength(0);

    const avisos = await withTenant(tenantA, (tx) => tx.select().from(notifications));
    expect(avisos.length).toBeGreaterThan(0);
    expect(avisos.every((item) => item.executionId && item.traceId)).toBe(true);

    const entregas = await withTenant(tenantA, (tx) => tx.select().from(deliveries));
    expect(entregas.every((item) => item.status !== 'paid')).toBe(true);

    const dependencias = dependenciasDe('APLICOM_ENTREGAS');
    expect(dependencias.every((item) => item.via === 'core' || item.via === 'metadado')).toBe(true);
    expect(dependencias.some((item) => item.destino === 'APLICOM_CLASSIXMAIL')).toBe(false);
  });
});
