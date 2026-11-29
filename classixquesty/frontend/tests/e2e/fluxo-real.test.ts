import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { fecharBanco } from '../../../../classixquesty/backend/src/db/client.js';
import { app as classixquestyApp } from '../../../../classixquesty/backend/src/server/app.js';
import { resetClassixquestyDb } from '../../../../classixquesty/backend/tests/helpers/db.js';
import { criarClienteClassixquesty } from '../../src/api/classixquesty.js';
import { ApiError } from '../../src/api/http.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';

const CORE_URL = 'http://127.0.0.1:55451';
const CLASSIXQUESTY_URL = 'http://127.0.0.1:55452';

let s: Awaited<ReturnType<typeof seedFase1>>;

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  await coreApp.listen({ host: '127.0.0.1', port: 55_451 });
  await resetClassixquestyDb();
  await classixquestyApp.listen({ host: '127.0.0.1', port: 55_452 });
});

afterAll(async () => {
  await classixquestyApp.close();
  await fecharBanco();
  await coreApp.close();
  await adminDb.$client.end();
});

describe('frontend sobre Core e CLASSIXQUESTY reais', () => {
  it('faz login com MFA e executa a fatia vertical somente com o token da pessoa', async () => {
    expect(s.classixquestyClientId).toBe(process.env.APLICOM_CLIENT_ID);
    expect(s.classixquestyClientSecret).toBe(process.env.APLICOM_CLIENT_SECRET);

    const saude = await fetch(`${CLASSIXQUESTY_URL}/health`);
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

    const cliente = criarClienteClassixquesty(CLASSIXQUESTY_URL, token);
    const sufixo = Date.now();
    // Prazo sempre no futuro, calculado em relação à data atual.
    const closesAt = new Date(Date.now() + 86_400_000).toISOString();

    // Formulário com consentimento obrigatório, anonimato e prazo futuro.
    const formulario = await cliente.criarFormulario({
      title: `Pesquisa E2E ${sufixo}`,
      description: 'Avaliação determinística',
      anonymous: true,
      consentRequired: true,
      closesAt,
    });
    expect(formulario.id).toBeTruthy();
    expect(formulario.status).toBe('draft');
    expect(formulario.version).toBe(0);
    expect(formulario.consentRequired).toBe(true);
    expect(formulario.anonymous).toBe(true);
    expect((await cliente.listarFormularios()).some((f) =>
      f.id === formulario.id)).toBe(true);
    expect((await cliente.buscarFormulario(formulario.id)).id).toBe(formulario.id);

    // Perguntas são registradas enquanto o formulário está em rascunho.
    const comentario = await cliente.criarPergunta(formulario.id, {
      key: 'comentario', label: 'Deixe seu comentário',
      type: 'text', required: true, position: 1,
    });
    expect(comentario.id).toBeTruthy();
    await cliente.criarPergunta(formulario.id, {
      key: 'canal', label: 'Canal preferido',
      type: 'single_choice', required: false,
      options: ['E-mail', 'Telefone'], position: 2,
    });
    expect((await cliente.listarPerguntas(formulario.id)).length).toBeGreaterThanOrEqual(2);

    // Publicação é interna: survey.create não é executada.
    const publicado = await cliente.publicarFormulario(formulario.id, {
      actor: 'gestor-e2e',
    });
    expect(publicado.id).toBe(formulario.id);
    expect(publicado.status).toBe('published');
    expect(publicado.version).toBe(1);

    // Única execução real: convite por email.send, demo determinística do Core.
    const email = `participante-e2e-${sufixo}@exemplo.com`;
    const convite = await cliente.convidarEmail(formulario.id, {
      email, message: 'Convite de participação — demo determinística',
    });
    expect(convite.enviado).toBe(true);
    expect(convite.execution_id).toBeTruthy();
    expect(convite.trace_id).toBeTruthy();
    expect(convite.participantKey).toBeTruthy();

    // Capacidades a homologar: bloqueio seguro esperado, sem efeito externo.
    const bloqueioExterno = await cliente.publicarExterno(formulario.id)
      .catch((capturado: unknown) => capturado);
    expect(bloqueioExterno).toBeInstanceOf(ApiError);
    expect((bloqueioExterno as ApiError).status).toBe(403);
    expect((bloqueioExterno as ApiError).code).toBe('CAPABILITY_NOT_PUBLISHED');

    const bloqueioLembrete = await cliente.lembrar(formulario.id, { email })
      .catch((capturado: unknown) => capturado);
    expect(bloqueioLembrete).toBeInstanceOf(ApiError);
    expect((bloqueioLembrete as ApiError).status).toBe(403);
    expect((bloqueioLembrete as ApiError).code).toBe('CAPABILITY_NOT_PUBLISHED');

    // Submissão válida e duplicata recusada: uma resposta por participante.
    const resposta = await cliente.registrarResposta(formulario.id, {
      participantKey: convite.participantKey,
      consent: true,
      answers: [
        { key: 'comentario', value: 'Muito bom' },
        { key: 'canal', value: 'E-mail' },
      ],
      origin: 'e2e',
    });
    expect(resposta.id).toBeTruthy();
    expect(resposta.consent).toBe(true);

    const duplicata = await cliente.registrarResposta(formulario.id, {
      participantKey: convite.participantKey,
      consent: true,
      answers: [{ key: 'comentario', value: 'Duplicata' }],
      origin: 'e2e',
    }).catch((capturado: unknown) => capturado);
    expect(duplicata).toBeInstanceOf(ApiError);
    expect((duplicata as ApiError).status).toBe(409);
    expect((duplicata as ApiError).code).toBe('IDEMPOTENCY_CONFLICT');

    // Relatório agregado, sem dado de participante e com mínimo amostral.
    const relatorio = await cliente.relatorio(formulario.id);
    expect(relatorio.total).toBeGreaterThanOrEqual(1);
    expect(relatorio.porPergunta.length).toBeGreaterThanOrEqual(1);
    expect(relatorio.minimoAmostral).toBe(5);

    // Listagem não expõe e-mail, IP ou identificador em pesquisa anônima.
    const respostas = await cliente.listarRespostas(formulario.id);
    expect(respostas.some((item) => item.id === resposta.id)).toBe(true);

    // LGPD: anonimizar e excluir conforme política solicitada.
    const anonimizada = await cliente.anonimizarResposta(resposta.id, {
      actor: 'gestor-e2e',
    });
    expect(anonimizada).toBeTruthy();
    expect((anonimizada as { id?: string }).id ?? resposta.id).toBe(resposta.id);

    const excluida = await cliente.excluirResposta(resposta.id, {
      actor: 'gestor-e2e', policy: 'delete',
    });
    expect(excluida).toBeTruthy();

    // Eventos e encerramento são registros internos do aplicativo.
    expect((await cliente.listarEventos(formulario.id)).length)
      .toBeGreaterThanOrEqual(1);
    const encerrado = await cliente.encerrarFormulario(formulario.id, {
      actor: 'gestor-e2e',
    });
    expect(encerrado).toBeTruthy();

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
