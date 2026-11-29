/**
 * E2E pronto: Core e backend da OFICINA reais, sem navegador fictício e sem
 * segredo no cliente. O `segredo-teste` existe apenas no ambiente de teste.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { fecharBanco } from '../../../backend/src/db/client.js';
import { app as oficinaApp } from '../../../backend/src/server/app.js';
import { resetOficinaDb } from '../../../backend/tests/helpers/db.js';
import { criarClienteOficina } from '../../src/api/oficina.js';
import { ApiError } from '../../src/api/http.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';

const CORE_URL = 'http://127.0.0.1:55459';
const OFICINA_URL = 'http://127.0.0.1:55460';

let s: Awaited<ReturnType<typeof seedFase1>>;

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();
  await coreApp.listen({ host: '127.0.0.1', port: 55_459 });
  await resetOficinaDb();
  await oficinaApp.listen({ host: '127.0.0.1', port: 55_460 });
});

afterAll(async () => {
  await oficinaApp.close();
  await fecharBanco();
  await coreApp.close();
  await adminDb.$client.end();
});

describe('frontend sobre Core e OFICINA reais', () => {
  it('faz login com MFA e executa a fatia vertical somente com o token da pessoa', async () => {
    expect(s.oficinaClientId).toBe(process.env.APLICOM_CLIENT_ID);
    expect(s.oficinaClientSecret).toBe(process.env.APLICOM_CLIENT_SECRET);

    const saude = await fetch(`${OFICINA_URL}/health`);
    expect(saude.status).toBe(200);
    expect(await saude.json()).toMatchObject({
      status: 'ok', app: 'APLICOM OFICINA',
    });

    const coreAuth = criarCoreAuth(CORE_URL);
    const login = await coreAuth.entrar(
      s.userEmail, s.userPassword, s.empresaA.id,
    );
    expect(login.mfaRequerido).toBe(true);
    expect(login.token).toBeTruthy();
    const token = await coreAuth.verificarMfa(
      login.token, gerarCodigoTotp(s.mfaSecret),
    );
    expect(token).not.toBe(login.token);

    const cliente = criarClienteOficina(OFICINA_URL, token);
    const sufixo = Date.now();

    // Veículo com placa cinza: a conversão é gravada pelo backend, sem consulta
    // a serviço externo e sem inventar marca ou modelo.
    const veiculo = await cliente.criarVeiculo({
      plate: 'ABC1234',
      customerName: 'Cliente E2E',
      customerEmail: `cliente-e2e-${sufixo}@exemplo.com`,
      make: 'Marca E2E',
      model: 'Modelo E2E',
      modelYear: 2026,
    });
    expect(veiculo.id).toBeTruthy();
    expect((await cliente.listarVeiculos('ABC1234')).some(
      (item) => item.id === veiculo.id,
    )).toBe(true);
    expect((await cliente.listarVeiculos('ABC1C34')).some(
      (item) => item.id === veiculo.id,
    )).toBe(true);

    const convertida = await cliente.converterPlaca(veiculo.id, {
      actor: 'oficial-e2e',
    });
    expect(convertida.placa ?? convertida.plate ?? convertida.valor).toBeTruthy();
    const historico = await cliente.listarPlacas(veiculo.id);
    expect(historico.length).toBeGreaterThanOrEqual(2);
    expect(historico.some((placa) => placa.originPlate === 'ABC1234')).toBe(true);

    // vehicle.data_query: fail-closed antes de qualquer validação ou chamada.
    const bloqueioPlaca = await cliente.consultarDadosPlaca(veiculo.id)
      .catch((capturado: unknown) => capturado);
    expect(bloqueioPlaca).toBeInstanceOf(ApiError);
    expect((bloqueioPlaca as ApiError).status).toBe(403);
    expect((bloqueioPlaca as ApiError).code).toBe('CAPABILITY_NOT_PUBLISHED');

    const peca = await cliente.criarPeca({
      sku: `PEC-E2E-${sufixo}`,
      description: 'Peça E2E',
      unitCostCents: 5000,
      quantityOnHand: 10,
      minQuantity: 2,
    });
    expect(peca.id).toBeTruthy();

    const box = await cliente.criarBox({ code: `BOX-E2E-${sufixo}` });
    expect(box.id).toBeTruthy();

    const ordem = await cliente.criarOrdem({
      vehicleId: veiculo.id,
      diagnostic: 'Revisão E2E',
      customerEmail: `cliente-e2e-${sufixo}@exemplo.com`,
    });
    expect(ordem.status).toBe('draft');

    const item = await cliente.adicionarItem(ordem.id, {
      kind: 'part', partId: peca.id, quantity: 2,
    });
    expect(item.totalCents).toBe(10_000);

    const orcamento = await cliente.gerarOrcamento(ordem.id);
    expect(orcamento.totalCents).toBe(10_000);
    const aprovado = await cliente.aprovarOrcamento(orcamento.id, {
      actor: 'gestor-e2e', approvalRecord: `APROVADO-E2E-${sufixo}`,
    });
    expect(aprovado.status).toBe('approved');

    const agendamento = await cliente.criarAgendamento(ordem.id, {
      bayId: box.id,
      team: 'Equipe E2E',
      startsAt: new Date(Date.now() + 3_600_000).toISOString(),
      endsAt: new Date(Date.now() + 7_200_000).toISOString(),
    });
    expect(agendamento.id).toBeTruthy();

    const iniciada = await cliente.iniciarOrdem(ordem.id);
    expect(iniciada.status).toBe('in_progress');

    const inspecao = await cliente.adicionarInspecao(ordem.id, {
      phase: 'entry',
      checklist: [{ item: 'Nível de óleo', ok: true }],
      photoKeys: [`foto-externa-${sufixo}`],
    });
    expect(inspecao.photoKeys).toEqual([`foto-externa-${sufixo}`]);

    // Única integração executada: email.send pelo Core, com idempotência.
    const conclusao = await cliente.concluirOrdem(ordem.id);
    expect(conclusao).toBeTruthy();

    const fechada = await cliente.fecharOrdem(ordem.id);
    expect(fechada.status).toBe('closed');
    expect(fechada.accountingMetadata?.destino).toBe('APLICOM_IAVENDAI');

    // fiscal.document_process: fail-closed e nenhuma mudança de status.
    const bloqueioFiscal = await cliente.emitirDocumentoFiscal(ordem.id)
      .catch((capturado: unknown) => capturado);
    expect(bloqueioFiscal).toBeInstanceOf(ApiError);
    expect((bloqueioFiscal as ApiError).status).toBe(403);
    expect((bloqueioFiscal as ApiError).code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect((await cliente.buscarOrdem(ordem.id)).status).toBe('closed');

    const eventos = await cliente.listarEventos(ordem.id);
    expect(eventos.some((evento) => evento.type === 'created')).toBe(true);
    expect(eventos.some((evento) => evento.type === 'completed')).toBe(true);
    expect(eventos.some((evento) => /invoice|document/i.test(evento.type)))
      .toBe(false);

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
