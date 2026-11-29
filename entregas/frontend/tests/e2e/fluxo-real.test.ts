/**
 * E2E pronto: APLICOM Core e backend da APLICOM ENTREGAS reais, cliente tipado
 * do navegador e nenhum segredo no frontend. As credenciais determinísticas
 * abaixo existem somente no processo de teste — nunca no código do aplicativo.
 *
 * Antes de executar: cluster de teste na porta 55432, migrações do Core e do
 * banco `aplicom_entregas` aplicadas. Nunca apontar esta suíte para produção.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { executions } from '../../../../aplicom-core/src/db/schema.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { limparCacheToken } from '../../../backend/src/core/client.js';
import { fecharBanco } from '../../../backend/src/db/client.js';
import { app as entregasApp } from '../../../backend/src/server/app.js';
import { resetEntregasDb } from '../../../backend/tests/helpers/db.js';
import { ApiError } from '../../src/api/http.js';
import { criarClienteEntregas } from '../../src/api/entregas.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';

const CORE_URL = 'http://127.0.0.1:55471';
const ENTREGAS_URL = 'http://127.0.0.1:55472';

type Seed = Awaited<ReturnType<typeof seedFase1>> & {
  entregas?: { id: string };
  entregasClientId?: string;
  entregasClientSecret?: string;
};

let s: Seed;

function comoApiError(erro: unknown): ApiError {
  expect(erro).toBeInstanceOf(ApiError);
  return erro as ApiError;
}

function janelaRota(): { startsAt: string; endsAt: string } {
  const inicio = new Date(Date.now() + 3_600_000);
  return {
    startsAt: inicio.toISOString(),
    endsAt: new Date(inicio.getTime() + 3_600_000).toISOString(),
  };
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1() as Seed;
  await coreApp.listen({ host: '127.0.0.1', port: 55_471 });
  await resetEntregasDb();
  limparCacheToken();
  await entregasApp.listen({ host: '127.0.0.1', port: 55_472 });
});

afterAll(async () => {
  await entregasApp.close();
  await fecharBanco();
  await coreApp.close();
  await adminDb.$client.end();
});

describe('frontend sobre Core e APLICOM ENTREGAS reais', () => {
  it('executa a fatia vertical com o token da pessoa e bloqueios fail-closed', async () => {
    // As credenciais de máquina do backend ficam no servidor de teste.
    expect(s.entregasClientId).toBe(process.env.APLICOM_CLIENT_ID);
    expect(s.entregasClientSecret).toBe(process.env.APLICOM_CLIENT_SECRET);

    const saude = await fetch(`${ENTREGAS_URL}/health`);
    expect(saude.status).toBe(200);
    expect(await saude.json()).toMatchObject({
      status: 'ok', app: 'APLICOM ENTREGAS',
    });

    const coreAuth = criarCoreAuth(CORE_URL);
    const login = await coreAuth.entrar(s.userEmail, s.userPassword, s.empresaA.id);
    expect(login.mfaRequerido).toBe(true);
    expect(login.token).toBeTruthy();
    const token = await coreAuth.verificarMfa(
      login.token, gerarCodigoTotp(s.mfaSecret),
    );
    expect(token).not.toBe(login.token);

    const cliente = criarClienteEntregas(ENTREGAS_URL, token);
    const sufixo = Date.now().toString(36).toUpperCase();

    // Cobertura local e frota -------------------------------------------------
    const zona = await cliente.criarZona({
      code: `ZONA-E2E-${sufixo}`, name: 'Centro', cepPrefix: '013',
    });
    expect(zona.tenantId).toBe(s.empresaA.id);
    expect((await cliente.listarZonas()).some((item) => item.id === zona.id))
      .toBe(true);

    const opcao = await cliente.criarOpcao({
      code: `OPC-E2E-${sufixo}`, description: 'Entrega no mesmo dia',
      amountCents: 1_500,
    });
    expect((await cliente.listarOpcoes()).some((item) => item.id === opcao.id))
      .toBe(true);

    const veiculo = await cliente.criarVeiculo({
      code: `VEI-E2E-${sufixo}`, plate: 'ABC1234', model: 'Van', capacityKg: 500,
    });
    expect(veiculo.plate).toBe('ABC1C34');
    expect(veiculo.originalPlate).toBe('ABC1234');
    expect((await cliente.listarVeiculos()).some((item) => item.id === veiculo.id))
      .toBe(true);

    const entregador = await cliente.criarEntregador({
      code: `MOT-E2E-${sufixo}`, name: 'Entregador E2E',
    });
    expect((await cliente.listarEntregadores()).some(
      (item) => item.id === entregador.id,
    )).toBe(true);

    const rota = await cliente.criarRota({
      code: `ROTA-E2E-${sufixo}`, vehicleId: veiculo.id,
      driverId: entregador.id, ...janelaRota(),
    });
    expect((await cliente.listarRotas()).some((item) => item.id === rota.id))
      .toBe(true);

    // Entrega idempotente, atribuída com posição única ------------------------
    const chave = `ent-e2e-${sufixo}`;
    const dadosEntrega = {
      idempotencyKey: chave,
      reference: 'pedido-opaco-externo',
      zoneId: zona.id, deliveryOptionId: opcao.id,
      recipientName: 'Destinatário E2E', address: 'Rua de teste, 100',
      cep: '01310-100',
      scheduledFrom: new Date().toISOString(),
      scheduledTo: new Date(Date.now() + 86_400_000).toISOString(),
    };
    const entrega = await cliente.criarEntrega(dadosEntrega);
    expect(entrega.status).toBe('pending');
    const repeticao = await cliente.criarEntrega(dadosEntrega);
    expect(repeticao.id).toBe(entrega.id);
    expect(repeticao.checkpoints).toHaveLength(1);

    const atribuida = await cliente.atribuirEntrega(entrega.id, {
      routeId: rota.id, position: 1,
    });
    expect(atribuida.status).toBe('assigned');
    expect((await cliente.buscarRota(rota.id)).deliveries[0].deliveryNumber)
      .toBe(entrega.deliveryNumber);

    // Fail-closed: nenhuma capacidade não publicada é executada --------------
    const entregaAntes = (await cliente.listarEntregas()).length;
    const execucoesAntes = (await adminDb.select().from(executions))
      .filter((registro) => {
        const codigo = registro.capabilityCode ?? '';
        return codigo.startsWith('shipping.') || codigo.startsWith('tracking.');
      });
    expect(execucoesAntes).toEqual([]);

    const bloqueioFrete = await cliente.cotarFrete({
      apiKey: 'chave-falsa',
      providerUrl: 'http://transportadora-falsa.local',
    }).then(() => null).catch((erro: unknown) => erro);
    const erroFrete = comoApiError(bloqueioFrete);
    expect(erroFrete.status).toBe(403);
    expect(erroFrete.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(erroFrete.capability).toBe('shipping.quote');

    const bloqueioRastreio = await cliente.consultarRastreio({
      trackingToken: 'token-falso', trackingNumber: 'RASTREIO-FALSO',
    }).then(() => null).catch((erro: unknown) => erro);
    const erroRastreio = comoApiError(bloqueioRastreio);
    expect(erroRastreio.status).toBe(403);
    expect(erroRastreio.capability).toBe('tracking.query');

    expect((await cliente.listarEntregas()).length).toBe(entregaAntes);
    expect((await adminDb.select().from(executions)).filter((registro) => {
      const codigo = registro.capabilityCode ?? '';
      return codigo.startsWith('shipping.') || codigo.startsWith('tracking.');
    })).toEqual([]);

    // Saída e conclusão: somente email.send, com execução e rastro ------------
    const execucoesEmailAntes = (await adminDb.select().from(executions))
      .filter((registro) => registro.capabilityCode === 'email.send');
    const saida = await cliente.iniciarRota(rota.id);
    expect(saida.status).toBe('in_progress');
    const emTransito = await cliente.buscarEntrega(entrega.id);
    expect(emTransito.status).toBe('in_transit');
    expect(emTransito.notifications).toHaveLength(1);
    expect(emTransito.notifications[0].idempotencyKey)
      .toBe(`entregas-saida-${entrega.id}`);
    expect(emTransito.notifications[0].executionId).toBeTruthy();
    expect(emTransito.notifications[0].traceId).toBeTruthy();

    const conclusao = await cliente.concluirEntrega(entrega.id, {
      recipientName: 'Recebedor E2E', reference: `COMP-E2E-${sufixo}`,
      note: 'Entregue na portaria', actor: 'entregador-e2e',
    });
    expect(conclusao.status).toBe('delivered');
    expect(conclusao.proof?.reference).toContain('COMP-E2E-');
    expect(conclusao.notifications).toHaveLength(2);
    expect(conclusao.notifications.some((item) =>
      item.idempotencyKey === `entregas-conclusao-${entrega.id}`)).toBe(true);

    const repeticaoConclusao = await cliente.concluirEntrega(entrega.id, {
      recipientName: 'Recebedor E2E', reference: `COMP-E2E-2-${sufixo}`,
      actor: 'entregador-e2e',
    });
    expect(repeticaoConclusao.replay).toBe(true);
    const execucoesEmailDepois = (await adminDb.select().from(executions))
      .filter((registro) => registro.capabilityCode === 'email.send');
    expect(execucoesEmailDepois).toHaveLength(execucoesEmailAntes.length + 2);

    // Relatório derivado das entregas do tenant ------------------------------
    const relatorio = await cliente.relatorioEntregas(
      new Date(Date.now() - 86_400_000).toISOString(),
      new Date(Date.now() + 86_400_000).toISOString(),
      'status',
    );
    expect(relatorio.groupBy).toBe('status');
    expect(relatorio.deliveryCount).toBeGreaterThan(0);
    expect(relatorio.groups.length).toBeGreaterThan(0);

    const todasExecucoes = await adminDb.select().from(executions);
    expect(todasExecucoes.every(
      (registro) => registro.capabilityCode === 'email.send',
    )).toBe(true);
    expect((await cliente.listarEntregas()).every(
      (item) => item.status !== 'paid',
    )).toBe(true);

    // Logout revoga o token da pessoa ----------------------------------------
    await coreAuth.sair(token);
    const depoisDoLogout = await coreApp.inject({
      method: 'POST',
      url: '/api/v1/services/execute',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        capability: 'email.send',
        parameters: { message: 'após logout' },
      },
    });
    expect(depoisDoLogout.statusCode).toBe(401);
  });
});
