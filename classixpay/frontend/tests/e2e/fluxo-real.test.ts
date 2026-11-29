import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { fecharBanco } from '../../../../classixpay/backend/src/db/client.js';
import { app as classixpayApp } from '../../../../classixpay/backend/src/server/app.js';
import { resetClassixpayDb } from '../../../../classixpay/backend/tests/helpers/db.js';
import { criarClienteClassixpay } from '../../src/api/classixpay.js';
import { ApiError } from '../../src/api/http.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';
import { eventosDaAssinatura } from '../../src/ui/format.js';

const CORE_URL = 'http://127.0.0.1:55443';
const CLASSIXPAY_URL = 'http://127.0.0.1:55444';

let s: Awaited<ReturnType<typeof seedFase1>>;

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  await coreApp.listen({ host: '127.0.0.1', port: 55_443 });
  await resetClassixpayDb();
  await classixpayApp.listen({ host: '127.0.0.1', port: 55_444 });
});

afterAll(async () => {
  await classixpayApp.close();
  await fecharBanco();
  await coreApp.close();
  await adminDb.$client.end();
});

describe('frontend sobre Core e CLASSIXPAY reais', () => {
  it('faz login com MFA e executa a fatia vertical somente com o token da pessoa', async () => {
    expect(s.classixpayClientId).toBe(process.env.APLICOM_CLIENT_ID);
    expect(s.classixpayClientSecret).toBe(process.env.APLICOM_CLIENT_SECRET);

    const saude = await fetch(`${CLASSIXPAY_URL}/health`);
    expect(saude.status).toBe(200);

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

    const cliente = criarClienteClassixpay(CLASSIXPAY_URL, token);
    const sufixo = Date.now();

    // Cobrança: pendente de homologação; nenhuma confirmação de pagamento.
    const cobranca = await cliente.criarCobranca({
      orderReference: `pedido-e2e-${sufixo}`,
      amountCents: 12_000,
      currency: 'BRL',
      dueDate: '2026-12-01',
      customerEmail: 'cliente-e2e@exemplo.com',
    });
    expect(cobranca.id).toBeTruthy();
    expect(cobranca.idempotencyKey).toBeTruthy();
    expect(cobranca.status).toBe('pending_homologacao');
    expect((await cliente.listarCobrancas()).some((c) => c.id === cobranca.id)).toBe(true);
    expect((await cliente.buscarCobranca(cobranca.id)).id).toBe(cobranca.id);

    // payment.charge não está publicada: bloqueio seguro esperado.
    const bloqueioCharge = await cliente.autorizarCobranca(cobranca.id)
      .catch((capturado: unknown) => capturado);
    expect(bloqueioCharge).toBeInstanceOf(ApiError);
    expect((bloqueioCharge as ApiError).status).toBe(403);
    expect((bloqueioCharge as ApiError).code).toBe('CAPABILITY_NOT_PUBLISHED');

    // Única execução real: demo determinística email.send do Core.
    const notificacao = await cliente.notificarCobranca(cobranca.id, {
      message: 'Aviso de cobrança — demo determinística',
    });
    expect(notificacao.enviado).toBe(true);
    expect(notificacao.execution_id).toBeTruthy();
    expect(notificacao.trace_id).toBeTruthy();

    // Assinatura com registro de eventos internos.
    const assinaturaCriada = await cliente.criarAssinatura({
      name: 'Assinatura E2E',
      amountCents: 9_900,
      currency: 'BRL',
      cycle: 'monthly',
    });
    expect(assinaturaCriada.id).toBeTruthy();
    await cliente.pausarAssinatura(assinaturaCriada.id, { actor: 'gestor-e2e' });
    await cliente.cancelarAssinatura(assinaturaCriada.id, { actor: 'gestor-e2e' });
    await cliente.renovarAssinatura(assinaturaCriada.id, { actor: 'gestor-e2e' });
    const assinaturas = await cliente.listarAssinaturas();
    const assinatura = assinaturas.find((a) => a.id === assinaturaCriada.id);
    expect(assinatura).toBeDefined();
    expect(eventosDaAssinatura(assinatura!).length).toBeGreaterThanOrEqual(3);

    // Reembolso acima do valor é recusado; o válido é registrado, mas bloqueado.
    const reembolsoAcima = await cliente.criarReembolso({
      chargeId: cobranca.id,
      amountCents: cobranca.amountCents + 1,
      actor: 'gestor-e2e',
      reason: 'valor acima da cobrança',
    }).catch((capturado: unknown) => capturado);
    expect(reembolsoAcima).toBeInstanceOf(ApiError);
    expect((reembolsoAcima as ApiError).status).toBe(400);

    const reembolso = await cliente.criarReembolso({
      chargeId: cobranca.id,
      amountCents: 1_000,
      actor: 'gestor-e2e',
      reason: 'solicitação da pessoa',
    });
    expect(reembolso.id).toBeTruthy();
    expect((await cliente.listarReembolsos()).some((r) => r.id === reembolso.id)).toBe(true);

    const bloqueioRefund = await cliente.autorizarReembolso(reembolso.id)
      .catch((capturado: unknown) => capturado);
    expect(bloqueioRefund).toBeInstanceOf(ApiError);
    expect((bloqueioRefund as ApiError).status).toBe(403);
    expect((bloqueioRefund as ApiError).code).toBe('CAPABILITY_NOT_PUBLISHED');

    // Extrato divergente e conciliação interna.
    await cliente.criarExtrato({
      chargeId: cobranca.id,
      externalId: `ext-e2e-${sufixo}`,
      amountCents: cobranca.amountCents - 100,
      currency: 'BRL',
      occurredAt: '2026-12-01',
    });
    const conciliacao = await cliente.executarConciliacao();
    expect(conciliacao.analisados).toBeGreaterThanOrEqual(1);
    expect(conciliacao.divergencias).toBeGreaterThanOrEqual(1);
    expect((await cliente.listarRevisoes()).length).toBeGreaterThanOrEqual(1);

    // Disputa com responsável e prazo.
    const disputa = await cliente.criarDisputa({
      chargeId: cobranca.id,
      reason: 'Contestação registrada no teste',
      evidence: 'evidência interna',
      responsible: 'gestor-e2e',
      deadline: '2026-12-10',
    });
    expect(disputa.id).toBeTruthy();
    expect((await cliente.listarDisputas()).some((d) => d.id === disputa.id)).toBe(true);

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
