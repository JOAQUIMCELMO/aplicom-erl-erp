import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { fecharBanco } from '../../../../convens/backend/src/db/client.js';
import { app as convensApp } from '../../../../convens/backend/src/server/app.js';
import { resetConvensDb } from '../../../../convens/backend/tests/helpers/db.js';
import { criarClienteConvens } from '../../src/api/convens.js';
import { ApiError } from '../../src/api/http.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';

const CORE_URL = 'http://127.0.0.1:55447';
const CONVENS_URL = 'http://127.0.0.1:55448';

let s: Awaited<ReturnType<typeof seedFase1>>;

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  await coreApp.listen({ host: '127.0.0.1', port: 55_447 });
  await resetConvensDb();
  await convensApp.listen({ host: '127.0.0.1', port: 55_448 });
}, 60_000);

afterAll(async () => {
  await convensApp.close();
  await fecharBanco();
  await coreApp.close();
  await adminDb.$client.end();
}, 60_000);

describe('frontend sobre Core e CONVENS reais', () => {
  it('faz login com MFA e executa a fatia vertical somente com o token da pessoa', async () => {
    expect(s.convensClientId).toBe(process.env.APLICOM_CLIENT_ID);
    expect(s.convensClientSecret).toBe(process.env.APLICOM_CLIENT_SECRET);

    const saude = await fetch(`${CONVENS_URL}/health`);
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

    const cliente = criarClienteConvens(CONVENS_URL, token);
    const sufixo = Date.now();

    // Contato com consentimento explícito e vínculo declarativo ao RCAFácil.
    const contato = await cliente.criarContato({
      name: `Contato E2E ${sufixo}`,
      email: `contato-e2e-${sufixo}@exemplo.com`,
      phone: '11999999999',
      tipo: 'cliente',
      origem: 'e2e',
      consentimento: true,
    });
    expect(contato.id).toBeTruthy();
    expect(contato.consentimento).toBe(true);
    expect(contato.anonimizado).toBe(false);
    expect((await cliente.listarContatos()).some((c) => c.id === contato.id)).toBe(true);
    expect((await cliente.buscarContato(contato.id)).id).toBe(contato.id);

    const oportunidadeRef = `opp-e2e-${sufixo}`;
    const vinculado = await cliente.vincularOportunidade(contato.id, {
      oportunidadeRef, actor: 'gestor-e2e',
    });
    expect(vinculado.oportunidadeRef).toBe(oportunidadeRef);

    const anonimizado = await cliente.anonimizarContato(contato.id, {
      actor: 'gestor-e2e',
    });
    expect(anonimizado.anonimizado).toBe(true);

    // Conversa: atribuição, encerramento, eventos e tags são registros internos.
    const conversa = await cliente.criarConversa({
      contactId: contato.id,
      channel: 'whatsapp',
      assunto: `Atendimento E2E ${sufixo}`,
    });
    expect(conversa.id).toBeTruthy();
    expect(conversa.status).toBe('aberta');
    expect(conversa.operator).toBeNull();
    expect((await cliente.listarConversas()).some((c) => c.id === conversa.id)).toBe(true);
    expect((await cliente.buscarConversa(conversa.id)).id).toBe(conversa.id);

    await cliente.atribuirConversa(conversa.id, {
      operator: 'operador-e2e', actor: 'gestor-e2e',
    });
    await cliente.adicionarTag(conversa.id, {
      tag: 'e2e', actor: 'gestor-e2e',
    });
    expect((await cliente.listarTags(conversa.id)).length).toBeGreaterThanOrEqual(1);
    expect((await cliente.listarEventosConversa(conversa.id)).length)
      .toBeGreaterThanOrEqual(1);
    const encerrada = await cliente.encerrarConversa(conversa.id, {
      actor: 'gestor-e2e',
    });
    expect(encerrada.status).toBe('encerrada');

    // Mensagem recebida é registrada; nenhuma saída externa é inferida.
    const mensagem = await cliente.registrarMensagem(conversa.id, {
      body: 'Mensagem recebida no teste', actor: 'gestor-e2e',
    });
    expect(mensagem.direction).toBe('inbound');
    expect(mensagem.status).toBe('registrada');
    expect((await cliente.listarMensagens(conversa.id)).some((m) =>
      m.id === mensagem.id)).toBe(true);

    // whatsapp.send não está publicada: bloqueio seguro esperado.
    const bloqueioWhatsapp = await cliente.enviarWhatsapp(conversa.id, {
      message: 'Teste de envio bloqueado',
    }).catch((capturado: unknown) => capturado);
    expect(bloqueioWhatsapp).toBeInstanceOf(ApiError);
    expect((bloqueioWhatsapp as ApiError).status).toBe(403);
    expect((bloqueioWhatsapp as ApiError).code).toBe('CAPABILITY_NOT_PUBLISHED');

    // Única execução real: demo determinística email.send do Core.
    const notificacao = await cliente.notificarEmail(conversa.id, {
      message: 'Aviso de atendimento — demo determinística',
    });
    expect(notificacao.enviado).toBe(true);
    expect(notificacao.execution_id).toBeTruthy();
    expect(notificacao.trace_id).toBeTruthy();

    // Catálogo conversacional.
    const sku = `SKU-E2E-${sufixo}`;
    const item = await cliente.criarItemCatalogo({
      sku, name: 'Produto E2E', amountCents: 12_000,
      currency: 'BRL', available: true,
    });
    expect(item.sku).toBe(sku);
    expect((await cliente.listarItensCatalogo()).some((i) => i.sku === sku)).toBe(true);
    const itemIndisponivel = await cliente.alternarDisponibilidade(item.id ?? sku, {
      available: false, actor: 'gestor-e2e',
    });
    expect(itemIndisponivel.available).toBe(false);
    // Reabastece antes do pedido: o domínio recusa SKU indisponível.
    const itemDisponivel = await cliente.alternarDisponibilidade(item.id ?? sku, {
      available: true, actor: 'gestor-e2e',
    });
    expect(itemDisponivel.available).toBe(true);

    // Pedido via conversa: pendente de homologação; charge é bloqueada.
    const pedido = await cliente.criarPedido({
      conversationId: conversa.id,
      items: [{ sku, quantity: 2 }],
      actor: 'gestor-e2e',
    });
    expect(pedido.id).toBeTruthy();
    expect(pedido.idempotencyKey).toBeTruthy();
    expect(pedido.totalCents).toBe(24_000);
    expect(pedido.status).toBe('pending_homologacao');
    expect(pedido.items.length).toBe(1);
    expect((await cliente.listarPedidos()).some((p) => p.id === pedido.id)).toBe(true);
    expect((await cliente.buscarPedido(pedido.id)).id).toBe(pedido.id);

    const bloqueioCharge = await cliente.cobrarPedido(pedido.id)
      .catch((capturado: unknown) => capturado);
    expect(bloqueioCharge).toBeInstanceOf(ApiError);
    expect((bloqueioCharge as ApiError).status).toBe(403);
    expect((bloqueioCharge as ApiError).code).toBe('CAPABILITY_NOT_PUBLISHED');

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
  }, 60_000);
});
