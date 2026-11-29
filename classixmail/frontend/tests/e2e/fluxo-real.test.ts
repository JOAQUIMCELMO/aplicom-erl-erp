import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { fecharBanco } from '../../../../classixmail/backend/src/db/client.js';
import { app as classixmailApp } from '../../../../classixmail/backend/src/server/app.js';
import { resetClassixmailDb } from '../../../../classixmail/backend/tests/helpers/db.js';
import { criarClienteClassixmail } from '../../src/api/classixmail.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';
import { campanhaEnviada, dominioVerificado, templateAprovado } from '../../src/ui/format.js';

const CORE_URL = 'http://127.0.0.1:55439';
const CLASSIXMAIL_URL = 'http://127.0.0.1:55440';

let s: Awaited<ReturnType<typeof seedFase1>>;

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  await coreApp.listen({ host: '127.0.0.1', port: 55_439 });
  await resetClassixmailDb();
  await classixmailApp.listen({ host: '127.0.0.1', port: 55_440 });
});

afterAll(async () => {
  await classixmailApp.close();
  await fecharBanco();
  await coreApp.close();
  await adminDb.$client.end();
});

describe('frontend sobre Core e CLASSIXMAIL reais', () => {
  it('faz login com MFA e executa a fatia vertical somente com o token da pessoa', async () => {
    const saude = await fetch(`${CLASSIXMAIL_URL}/health`);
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

    const cliente = criarClienteClassixmail(CLASSIXMAIL_URL, token);
    const sufixo = Date.now();

    const caixa = await cliente.criarCaixa({
      name: 'Caixa E2E',
      address: `caixa-${sufixo}@exemplo.com`,
    });
    expect(caixa.id).toBeTruthy();
    expect((await cliente.listarCaixas()).some((c) => c.id === caixa.id)).toBe(true);

    const dominioCriado = await cliente.criarDominio({
      domain: `e2e-${sufixo}.exemplo.com`,
    });
    const dominio = await cliente.verificarDominio(dominioCriado.id, {
      actor: ' responsavel-e2e ',
      evidence: ' verificação interna homologada ',
    });
    expect(dominioVerificado(dominio)).toBe(true);
    expect((await cliente.listarDominios()).some((d) => d.id === dominio.id)).toBe(true);

    const templateCriado = await cliente.criarTemplate({
      name: 'Template E2E',
      subject: 'Mensagem de teste',
      body: 'Olá {{nome}}, esta é uma mensagem de teste.',
    });
    const template = await cliente.aprovarTemplate(templateCriado.id, {
      actor: 'aprovador-e2e',
    });
    expect(templateAprovado(template)).toBe(true);
    expect((await cliente.listarTemplates()).some((t) => t.id === template.id)).toBe(true);

    const destinatarios = [
      `destinatario-a-${sufixo}@exemplo.com`,
      `destinatario-b-${sufixo}@exemplo.com`,
    ];
    const campanha = await cliente.criarCampanha({
      name: 'Campanha E2E',
      mailboxId: caixa.id,
      domainId: dominio.id,
      templateId: template.id,
      recipients: destinatarios,
    });
    expect(campanha.id).toBeTruthy();
    expect((await cliente.buscarCampanha(campanha.id)).id).toBe(campanha.id);

    const agendada = await cliente.agendarCampanha(campanha.id);
    expect(['scheduled', 'sent']).toContain(String(agendada.status));

    const resultado = await cliente.enviarCampanha(campanha.id);
    expect(resultado.enviados).toBe(2);
    expect(resultado.ignorados).toBe(0);
    expect(resultado.executions).toHaveLength(2);
    for (const execucao of resultado.executions) {
      expect(execucao.recipient_id).toBeTruthy();
      expect(execucao.execution_id).toBeTruthy();
      expect(execucao.trace_id).toBeTruthy();
    }
    expect(new Set(resultado.executions.map((e) => e.execution_id)).size).toBe(2);

    const envios = await cliente.listarEnvios(campanha.id);
    expect(envios.length).toBe(2);

    const antesDoOptOut = await cliente.listarDestinatarios(campanha.id);
    expect(antesDoOptOut.length).toBe(2);
    await cliente.marcarOptOut(antesDoOptOut[0].id);
    const depoisDoOptOut = await cliente.listarDestinatarios(campanha.id);
    expect(depoisDoOptOut.some((d) => d.id === antesDoOptOut[0].id)).toBe(true);

    const resultadoAposOptOut = await cliente.enviarCampanha(campanha.id);
    expect(resultadoAposOptOut.ignorados).toBeGreaterThanOrEqual(1);

    const enviada = await cliente.buscarCampanha(campanha.id);
    expect(campanhaEnviada(enviada)).toBe(true);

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
