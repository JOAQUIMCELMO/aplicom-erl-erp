import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { fecharBanco } from '../../../../rcafacil/backend/src/db/client.js';
import { app as rcafacilApp } from '../../../../rcafacil/backend/src/server/app.js';
import { resetRcafacilDb } from '../../../../rcafacil/backend/tests/helpers/db.js';
import { criarClienteRcafacil } from '../../src/api/rcafacil.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';

const CORE_URL = 'http://127.0.0.1:55435';
const RCAFACIL_URL = 'http://127.0.0.1:55436';

let s: Awaited<ReturnType<typeof seedFase1>>;

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();
  await coreApp.listen({ host: '127.0.0.1', port: 55_435 });
  await resetRcafacilDb();
  await rcafacilApp.listen({ host: '127.0.0.1', port: 55_436 });
});

afterAll(async () => {
  await rcafacilApp.close();
  await coreApp.close();
  await fecharBanco();
  await adminDb.$client.end();
});

describe('frontend sobre Core e RCAFácil reais', () => {
  it('faz login com MFA e executa a fatia vertical somente com o token da pessoa', async () => {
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

    const cliente = criarClienteRcafacil(RCAFACIL_URL, token);

    const contato = await cliente.criarContato({
      name: 'Contato E2E',
      email: `e2e-${Date.now()}@exemplo.com`,
      kind: 'person',
    });
    expect((await cliente.listarContatos()).some((c) => c.id === contato.id)).toBe(true);

    const oportunidade = await cliente.criarOportunidade({
      contactId: contato.id,
      title: 'Oportunidade E2E',
      amountCents: 150_000,
      stage: 'proposal',
      probability: 60,
      ownerId: 'vendedor-e2e',
    });
    expect((await cliente.buscarOportunidade(oportunidade.id)).id).toBe(oportunidade.id);

    const movida = await cliente.moverEtapa(oportunidade.id, {
      toStage: 'negotiation',
      actor: 'vendedor-e2e',
      reason: 'avanço após proposta',
    });
    expect(movida.stage).toBe('negotiation');
    expect((await cliente.historicoEtapas(oportunidade.id)).length).toBeGreaterThan(1);

    const atividade = await cliente.criarAtividade(oportunidade.id, {
      kind: 'call',
      description: 'Ligação de acompanhamento',
    });
    await cliente.concluirAtividade(atividade.id);
    expect(
      (await cliente.listarAtividades(oportunidade.id))
        .find((a) => a.id === atividade.id)?.completedAt,
    ).toBeTruthy();

    const proposta = await cliente.criarProposta(
      oportunidade.id, 'Proposta detalhada para homologação.',
    );
    await cliente.submeterProposta(proposta.id);
    await cliente.aprovarProposta(proposta.id, 'gerente-e2e');
    const envio = await cliente.enviarProposta(proposta.id);
    expect(envio.success).toBe(true);
    expect(envio.execution_id).toBeTruthy();
    expect(envio.trace_id).toBeTruthy();

    const previsao = await cliente.previsao();
    expect(previsao.total_cents).toBeGreaterThan(0);

    await cliente.criarMeta({
      ownerId: 'vendedor-e2e',
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
      targetCents: 1_000_000,
    });
    expect((await cliente.listarMetas()).length).toBeGreaterThan(0);

    const comissoes = await cliente.calcularComissoes(1_000);
    expect(comissoes.criadas).toBeGreaterThan(0);
    expect((await cliente.listarComissoes()).length).toBeGreaterThan(0);

    await coreAuth.sair(token);
    // D5 é aplicado pelo Core: o token revogado deixa de autorizar execuções.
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
