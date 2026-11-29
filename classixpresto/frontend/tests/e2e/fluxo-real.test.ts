import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { fecharBanco } from '../../../backend/src/db/client.js';
import { app as classixprestoApp } from '../../../backend/src/server/app.js';
import { resetClassixPrestoDb } from '../../../backend/tests/helpers/db.js';
import { criarClienteClassixpresto } from '../../src/api/classixpresto.js';
import { ApiError } from '../../src/api/http.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';

const CORE_URL = 'http://127.0.0.1:55455';
const CLASSIXPRESTO_URL = 'http://127.0.0.1:55456';

let s: Awaited<ReturnType<typeof seedFase1>>;

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  await coreApp.listen({ host: '127.0.0.1', port: 55_455 });
  await resetClassixPrestoDb();
  await classixprestoApp.listen({ host: '127.0.0.1', port: 55_456 });
});

afterAll(async () => {
  await classixprestoApp.close();
  await fecharBanco();
  await coreApp.close();
  await adminDb.$client.end();
});

describe('frontend sobre Core e CLASSIXPRESTO reais', () => {
  it('faz login com MFA e executa a fatia vertical somente com o token da pessoa', async () => {
    expect(s.classixprestoClientId).toBe(process.env.APLICOM_CLIENT_ID);
    expect(s.classixprestoClientSecret).toBe(process.env.APLICOM_CLIENT_SECRET);

    const saude = await fetch(`${CLASSIXPRESTO_URL}/health`);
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

    const cliente = criarClienteClassixpresto(CLASSIXPRESTO_URL, token);
    const sufixo = Date.now();
    const periodo = new Date().toISOString().slice(0, 7);
    const spentAt = new Date().toISOString();

    // Política de alçada: até 1.000 é automático; acima disso vai ao primeiro
    // aprovador; a partir de 10.000 vai ao segundo.
    const politica = await cliente.criarPolitica({
      category: 'transporte',
      costCenter: 'CC-E2E',
      maxAutoApproveCents: 1_000,
      firstApprover: 'gestor-e2e',
      secondApprover: 'diretor-e2e',
      secondThresholdCents: 10_000,
      recipientEmail: 'aprovador-e2e@exemplo.com',
    });
    expect(politica.id).toBeTruthy();
    expect(politica.firstApprover).toBe('gestor-e2e');
    expect((await cliente.listarPoliticas()).some((p) => p.id === politica.id))
      .toBe(true);

    // Despesa acima da alçada automática: aguarda o aprovador responsável.
    const despesa = await cliente.criarDespesa({
      description: `Despesa E2E ${sufixo}`,
      amountCents: 1_500,
      currency: 'BRL',
      category: 'transporte',
      costCenter: 'CC-E2E',
      spentAt,
      receiptKey: `recibo-e2e-${sufixo}`,
    });
    expect(despesa.id).toBeTruthy();
    expect(despesa.status).toBe('draft');
    expect((await cliente.listarDespesas()).some((d) => d.id === despesa.id))
      .toBe(true);
    expect((await cliente.buscarDespesa(despesa.id)).id).toBe(despesa.id);

    const submetida = await cliente.submeterDespesa(despesa.id, {
      actor: 'colaborador-e2e',
    });
    expect(submetida.status).toBe('pending_approval');
    expect(submetida.requiredApprover).toBe('gestor-e2e');

    // D17: as duas capacidades a homologar são bloqueadas antes de qualquer
    // efeito externo. Nenhum documento é validado e nenhum reembolso ocorre.
    for (const acao of [
      () => cliente.processarDocumento(despesa.id),
      () => cliente.reembolsar(despesa.id),
    ]) {
      const bloqueio = await acao().catch((capturado: unknown) => capturado);
      expect(bloqueio).toBeInstanceOf(ApiError);
      expect((bloqueio as ApiError).status).toBe(403);
      expect((bloqueio as ApiError).code).toBe('CAPABILITY_NOT_PUBLISHED');
    }
    expect((await cliente.buscarDespesa(despesa.id)).status)
      .toBe('pending_approval');

    // Única capacidade executada de verdade: aviso de decisão por email.send
    // (demo determinística do Core), com decisão registrada no aplicativo.
    const aprovada = await cliente.aprovarDespesa(despesa.id, {
      actor: 'gestor-e2e', parecer: 'Aprovada no teste E2E',
    });
    expect(aprovada.id).toBe(despesa.id);
    expect(aprovada.status).toBe('approved');
    expect(aprovada.actor).toBe('gestor-e2e');
    expect(aprovada.parecer).toBe('Aprovada no teste E2E');

    // Rejeição segue a mesma porta: somente o aprovador responsável decide.
    const rejeicao = await cliente.criarDespesa({
      description: `Rejeição E2E ${sufixo}`,
      amountCents: 1_500,
      currency: 'BRL',
      category: 'transporte',
      costCenter: 'CC-E2E',
      spentAt,
      receiptKey: `recibo-rejeicao-${sufixo}`,
    });
    await cliente.submeterDespesa(rejeicao.id, { actor: 'colaborador-e2e' });
    const rejeitada = await cliente.rejeitarDespesa(rejeicao.id, {
      actor: 'gestor-e2e', parecer: 'Comprovante divergente',
    });
    expect(rejeitada.status).toBe('rejected');
    expect(rejeitada.actor).toBe('gestor-e2e');

    const aprovarSemResponsabilidade = await cliente.aprovarDespesa(rejeicao.id, {
      actor: 'diretor-e2e',
    }).catch((capturado: unknown) => capturado);
    expect(aprovarSemResponsabilidade).toBeInstanceOf(ApiError);
    expect((aprovarSemResponsabilidade as ApiError).status).toBe(400);

    // Alçada automática: a política aprova sem notificação de aprovador.
    const automatica = await cliente.criarDespesa({
      description: `Alçada automática ${sufixo}`,
      amountCents: 500,
      currency: 'BRL',
      category: 'transporte',
      costCenter: 'CC-E2E',
      spentAt,
      receiptKey: `recibo-auto-${sufixo}`,
    });
    const automaticaSubmetida = await cliente.submeterDespesa(automatica.id, {
      actor: 'colaborador-e2e',
    });
    expect(automaticaSubmetida.status).toBe('approved');
    expect(automaticaSubmetida.requiredApprover).toBeNull();

    // Adiantamento e baixa na prestação de contas: sem reembolso.
    const adiantamento = await cliente.criarAdiantamento({
      collaboratorKey: 'colaborador-e2e',
      amountCents: 50_000,
      currency: 'BRL',
    });
    expect(adiantamento.balanceCents).toBe(50_000);
    const comAdiantamento = await cliente.criarDespesa({
      description: `Adiantamento E2E ${sufixo}`,
      amountCents: 1_500,
      currency: 'BRL',
      category: 'transporte',
      costCenter: 'CC-E2E',
      spentAt,
      receiptKey: `recibo-adiantamento-${sufixo}`,
      advanceId: adiantamento.id,
    });
    await cliente.submeterDespesa(comAdiantamento.id, {
      actor: 'colaborador-e2e',
    });
    await cliente.aprovarDespesa(comAdiantamento.id, {
      actor: 'gestor-e2e', parecer: 'Prestação de contas conferida',
    });
    const baixa = await cliente.baixarAdiantamento(comAdiantamento.id, {
      advanceId: adiantamento.id,
      actor: 'colaborador-e2e',
    });
    expect(baixa).toBeTruthy();
    const saldo = (await cliente.listarAdiantamentos())
      .find((item) => item.id === adiantamento.id);
    expect(saldo?.balanceCents).toBe(48_500);

    // Eventos são devolvidos pela API; o navegador nunca os infere.
    const eventos = await cliente.listarEventos(despesa.id);
    expect(eventos.some((evento) => evento.type === 'submitted')).toBe(true);
    expect(eventos.some((evento) => evento.type === 'approved')).toBe(true);
    expect(eventos.some((evento) => /document|refund|reimburse/i.test(evento.type)))
      .toBe(false);

    // Fechamento de período e reabertura como exceção justificada.
    const fechamento = await cliente.criarFechamento({
      period: periodo,
      closesAt: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(fechamento.status).toBe('open');
    const fechado = await cliente.fecharPeriodo(fechamento.id, {
      actor: 'gestor-e2e',
    });
    expect(fechado.status).toBe('closed');
    const reaberto = await cliente.reabrirPeriodo(fechamento.id, {
      actor: 'gestor-e2e',
      justification: 'Ajuste autorizado no teste E2E',
    });
    expect(reaberto.status).toBe('open');

    // Lote contábil: apenas despesas aprovadas do tenant e do período.
    const lote = await cliente.gerarLote({ period: periodo });
    expect(lote.id).toBeTruthy();
    expect(lote.count).toBeGreaterThanOrEqual(3);
    expect(lote.totalCents).toBeGreaterThanOrEqual(3_500);
    expect(lote.lines.some((linha) => {
      const item = linha as { expenseId?: string };
      return item.expenseId === rejeicao.id;
    })).toBe(false);
    expect((await cliente.listarLotes()).some((item) => item.id === lote.id))
      .toBe(true);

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
