import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { emitirToken } from '../../../../aplicom-core/src/modules/auth/token.service.js';
import { executions } from '../../../../aplicom-core/src/db/schema.js';
import { limparCacheToken } from '../../src/core/client.js';
import { fecharBanco, withTenant } from '../../src/db/client.js';
import {
  emailOutbox, formEvents, formVersions, invitations, responseEvents, responses,
} from '../../src/db/schema.js';
import { app as classixquestyApp } from '../../src/server/app.js';
import { resetClassixquestyDb } from '../helpers/db.js';

let s: Awaited<ReturnType<typeof seedFase1>>;
let tokenA: string;
let tokenB: string;
let tenantA: string;
let tenantB: string;

const PREFIXO = '/api/v1/classixquesty';

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

/** Nenhuma chave de endereço IP e nenhum valor com formato de IP. */
function expectSemIp(corpo: unknown): void {
  const chavesProibidas = new Set([
    'ip', 'ipaddress', 'ip_address', 'clientip', 'client_ip', 'remoteaddr',
  ]);
  const chaves = new Set<string>();
  function visitar(valor: unknown): void {
    if (Array.isArray(valor)) {
      valor.forEach(visitar);
    } else if (valor !== null && typeof valor === 'object') {
      for (const [chave, conteudo] of Object.entries(valor)) {
        chaves.add(chave.toLowerCase());
        visitar(conteudo);
      }
    }
  }
  visitar(corpo);
  expect([...chaves].filter((chave) => chavesProibidas.has(chave))).toEqual([]);
  expect(JSON.stringify(corpo)).not.toMatch(/\b(?:\d{1,3}\.){3}\d{1,3}\b/);
}

function futuro(): string {
  return new Date(Date.now() + 3_600_000).toISOString();
}

function passado(): string {
  return new Date(Date.now() - 86_400_000).toISOString();
}

async function criarFormulario(opcoes: {
  title: string;
  anonymous?: boolean;
  consentRequired?: boolean;
  closesAt?: string;
}) {
  const resposta = await classixquestyApp.inject({
    method: 'POST',
    url: `${PREFIXO}/forms`,
    headers: auth(tokenA),
    payload: {
      title: opcoes.title,
      description: 'Pesquisa de satisfação da fatia vertical.',
      anonymous: opcoes.anonymous ?? false,
      consentRequired: opcoes.consentRequired ?? false,
      closesAt: opcoes.closesAt ?? futuro(),
    },
  });
  expect(resposta.statusCode).toBe(201);
  return resposta.json() as { id: string; status: string; version: number };
}

async function adicionarPerguntas(formId: string) {
  const perguntas = [
    {
      key: 'satisfacao',
      label: 'Como você avalia o atendimento?',
      type: 'scale',
      required: true,
      position: 1,
    },
    {
      key: 'comentario',
      label: 'Deixe um comentário',
      type: 'text',
      required: false,
      position: 2,
    },
    {
      key: 'canal',
      label: 'Por qual canal você nos conheceu?',
      type: 'single_choice',
      required: false,
      options: ['email', 'site'],
      position: 3,
    },
  ];
  for (const pergunta of perguntas) {
    const resposta = await classixquestyApp.inject({
      method: 'POST',
      url: `${PREFIXO}/forms/${formId}/questions`,
      headers: auth(tokenA),
      payload: pergunta,
    });
    expect(resposta.statusCode).toBe(201);
  }
}

async function publicar(formId: string) {
  const resposta = await classixquestyApp.inject({
    method: 'POST',
    url: `${PREFIXO}/forms/${formId}/publish`,
    headers: auth(tokenA),
    payload: { actor: 'operador-e2e' },
  });
  expect(resposta.statusCode).toBe(200);
  return resposta.json() as { id: string; status: string; version: number };
}

async function formularioPublicado(
  title: string,
  opcoes: { anonymous?: boolean; consentRequired?: boolean; closesAt?: string } = {},
) {
  const form = await criarFormulario({ title, ...opcoes });
  await adicionarPerguntas(form.id);
  const publicado = await publicar(form.id);
  return { ...form, ...publicado };
}

function respostaPadrao(participantKey: string) {
  return {
    participantKey,
    consent: true,
    answers: [
      { key: 'satisfacao', value: 5 },
      { key: 'comentario', value: 'Ótimo atendimento' },
    ],
    origin: 'link-e2e',
  };
}

async function enviarResposta(
  formId: string,
  payload: unknown,
  token = tokenA,
) {
  return classixquestyApp.inject({
    method: 'POST',
    url: `${PREFIXO}/forms/${formId}/responses`,
    headers: auth(token),
    payload,
  });
}

async function todasExecucoes() {
  return adminDb.select().from(executions);
}

/** Nenhuma capacidade a homologar pode aparecer na tabela de execuções. */
async function execucoesNaoHomologadas() {
  const todas = await todasExecucoes();
  return todas.filter((execucao) => {
    const codigo = execucao.capabilityCode ?? '';
    return codigo.startsWith('survey.')
      || codigo.startsWith('notification.')
      || codigo.startsWith('whatsapp.')
      || codigo.startsWith('payment.');
  });
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();
  tenantA = s.empresaA.id;
  tenantB = s.empresaB.id;

  const resposta = await coreApp.inject({
    method: 'POST',
    url: '/api/v1/auth/token',
    payload: {
      grant_type: 'client_credentials',
      client_id: s.classixquestyClientId,
      client_secret: s.classixquestyClientSecret,
    },
  });
  expect(resposta.statusCode).toBe(200);
  tokenA = resposta.json().access_token;

  tokenB = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_CLASSIXQUESTY',
    tenantId: tenantB,
    scope: 'full',
  });

  // O JWKS é buscado por HTTP pelo CLASSIXQUESTY; as demais chamadas usam inject.
  await coreApp.listen({ host: '127.0.0.1', port: 55_449 });
  await resetClassixquestyDb();
  limparCacheToken();
});

afterAll(async () => {
  await classixquestyApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('APLICOM CLASSIXQUESTY — fatia vertical com Core real', () => {
  it('expõe health sem token e recusa listagem de formulários sem token', async () => {
    const health = await classixquestyApp.inject({
      method: 'GET', url: '/health',
    });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'APLICOM_CLASSIXQUESTY' });

    const semToken = await classixquestyApp.inject({
      method: 'GET', url: `${PREFIXO}/forms`,
    });
    expect(semToken.statusCode).toBe(401);
    expect(semToken.json().error.code).toBe('UNAUTHORIZED');
    expect(semToken.json().error.message).toBeTruthy();
    expect(typeof semToken.json().trace_id).toBe('string');
  });

  it('cria rascunho, adiciona perguntas e publica com snapshot versionado', async () => {
    const form = await criarFormulario({ title: 'Formulário versionado E2E' });
    expect(form.status).toBe('draft');
    expect(form.version).toBe(0);

    const antes = await classixquestyApp.inject({
      method: 'POST',
      url: `${PREFIXO}/forms/${form.id}/questions`,
      headers: auth(tokenA),
      payload: {
        key: 'pergunta-temporaria',
        label: 'Pergunta de rascunho',
        type: 'text',
        required: false,
      },
    });
    expect(antes.statusCode).toBe(201);
    expect(antes.json()).toEqual(expect.objectContaining({
      formId: form.id,
      version: 0,
      position: 1,
      options: [],
    }));

    const perguntas = await classixquestyApp.inject({
      method: 'GET',
      url: `${PREFIXO}/forms/${form.id}/questions`,
      headers: auth(tokenA),
    });
    expect(perguntas.statusCode).toBe(200);
    expect(perguntas.json()).toHaveLength(1);

    const publicado = await publicar(form.id);
    expect(publicado).toEqual(expect.objectContaining({
      id: form.id,
      status: 'published',
      version: 1,
    }));
    expect(publicado.publishedAt).toBeTruthy();

    const snapshots = await withTenant(tenantA, (tx) => tx.select()
      .from(formVersions)
      .where(and(
        eq(formVersions.tenantId, tenantA),
        eq(formVersions.formId, form.id),
      )));
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]?.version).toBe(1);
    expect(snapshots[0]?.definition.questions[0]?.key).toBe('pergunta-temporaria');
    expect(snapshots[0]?.publishedBy).toBe('operador-e2e');

    const recusa = await classixquestyApp.inject({
      method: 'POST',
      url: `${PREFIXO}/forms/${form.id}/questions`,
      headers: auth(tokenA),
      payload: {
        key: 'nova-pergunta',
        label: 'Pergunta após publicação',
        type: 'text',
        required: false,
      },
    });
    expect(recusa.statusCode).toBe(400);
    expect(recusa.json().error.code).toBe('INVALID_REQUEST');
  });

  it('envia convite por email.send com idempotência e sem duplicar execução', async () => {
    const form = await formularioPublicado('Formulário com convite E2E');
    const execucoesAntes = (await todasExecucoes())
      .filter((item) => item.capabilityCode === 'email.send');

    const primeiro = await classixquestyApp.inject({
      method: 'POST',
      url: `${PREFIXO}/forms/${form.id}/invite`,
      headers: auth(tokenA),
      payload: { email: 'convidado@empresa-a.com', message: 'Participe da pesquisa.' },
    });
    expect(primeiro.statusCode).toBe(200);
    const convite = primeiro.json() as {
      execution_id: string; trace_id: string; enviado: boolean; participantKey: string;
    };
    expect(convite.enviado).toBe(true);
    expect(convite.execution_id).toBeTruthy();
    expect(convite.trace_id).toBeTruthy();
    expect(convite.participantKey).toBeTruthy();

    const execucoesDepois = (await todasExecucoes())
      .filter((item) => item.capabilityCode === 'email.send');
    expect(execucoesDepois).toHaveLength(execucoesAntes.length + 1);
    expect(execucoesDepois.some((item) => item.id === convite.execution_id)).toBe(true);

    const repetido = await classixquestyApp.inject({
      method: 'POST',
      url: `${PREFIXO}/forms/${form.id}/invite`,
      headers: auth(tokenA),
      payload: { email: 'convidado@empresa-a.com', message: 'Mensagem diferente.' },
    });
    expect(repetido.statusCode).toBe(200);
    expect(repetido.json()).toEqual(convite);

    const execucoesRepetidas = (await todasExecucoes())
      .filter((item) => item.capabilityCode === 'email.send');
    expect(execucoesRepetidas).toHaveLength(execucoesDepois.length);

    const registros = await withTenant(tenantA, (tx) => tx.select()
      .from(invitations)
      .where(and(
        eq(invitations.tenantId, tenantA),
        eq(invitations.idempotencyKey,
          `classixquesty-${form.id}-invite-convidado@empresa-a.com`),
      )));
    expect(registros).toHaveLength(1);
    expect(registros[0]?.executionId).toBe(convite.execution_id);
    expect(registros[0]?.traceId).toBe(convite.trace_id);
    expect(registros[0]?.connectorVersion).toBeTruthy();
    const chaveOutbox = `classixquesty-${form.id}-invite-convidado@empresa-a.com`;
    const eventos = await withTenant(tenantA, (tx) => tx.select()
      .from(emailOutbox)
      .where(eq(emailOutbox.idempotencyKey, chaveOutbox)));
    expect(eventos).toHaveLength(1);
    expect(eventos[0]?.status).toBe('publicado');
    expect(eventos[0]?.executionId).toBe(convite.execution_id);
  });

  it('nega publish-external e remind com 403 sem chamar o Core nem mudar status', async () => {
    const form = await formularioPublicado('Formulário bloqueado por homologação');
    const execucoesAntes = await todasExecucoes();

    const externo = await classixquestyApp.inject({
      method: 'POST',
      url: `${PREFIXO}/forms/${form.id}/publish-external`,
      headers: auth(tokenA),
    });
    expect(externo.statusCode).toBe(403);
    expect(externo.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(externo.json().error.message).toContain('homologação');
    expect(externo.json().error.details).toEqual(expect.objectContaining({
      capability: 'survey.create',
    }));

    const lembrete = await classixquestyApp.inject({
      method: 'POST',
      url: `${PREFIXO}/forms/${form.id}/remind`,
      headers: auth(tokenA),
    });
    expect(lembrete.statusCode).toBe(403);
    expect(lembrete.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(lembrete.json().error.message).toContain('homologação');
    expect(lembrete.json().error.details).toEqual(expect.objectContaining({
      capability: 'notification.push',
    }));

    const consulta = await classixquestyApp.inject({
      method: 'GET',
      url: `${PREFIXO}/forms/${form.id}`,
      headers: auth(tokenA),
    });
    expect(consulta.json().status).toBe('published');
    expect(consulta.json().version).toBe(1);
    expect(await todasExecucoes()).toHaveLength(execucoesAntes.length);
    expect(await execucoesNaoHomologadas()).toEqual([]);
  });

  it('aceita resposta válida, rejeita duplicata e não grava sem consentimento', async () => {
    const form = await formularioPublicado('Formulário de respostas E2E', {
      consentRequired: true,
    });
    const resposta = await enviarResposta(
      form.id, respostaPadrao('participante-valido-1'),
    );
    expect(resposta.statusCode).toBe(201);
    expect(resposta.json()).toEqual(expect.objectContaining({
      formId: form.id,
      anonymous: false,
      consent: true,
    }));
    expect(resposta.json().answers).toHaveLength(2);

    const duplicata = await enviarResposta(
      form.id, respostaPadrao('participante-valido-1'),
    );
    expect(duplicata.statusCode).toBe(409);
    expect(duplicata.json().error.code).toBe('IDEMPOTENCY_CONFLICT');

    const semConsentimento = await enviarResposta(form.id, {
      ...respostaPadrao('participante-sem-consentimento'),
      consent: false,
    });
    expect(semConsentimento.statusCode).toBe(400);
    expect(semConsentimento.json().error.code).toBe('INVALID_REQUEST');

    const chaveDesconhecida = await enviarResposta(form.id, {
      ...respostaPadrao('participante-chave-invalida'),
      answers: [{ key: 'inexistente', value: 'x' }],
    });
    expect(chaveDesconhecida.statusCode).toBe(400);

    const gravados = await withTenant(tenantA, (tx) => tx.select()
      .from(responses)
      .where(and(
        eq(responses.tenantId, tenantA),
        eq(responses.formId, form.id),
      )));
    expect(gravados).toHaveLength(1);
    expect(gravados[0]?.participantKey).toBe('participante-valido-1');
  });

  it('recusa resposta após o prazo sem gravar dado parcial', async () => {
    const form = await formularioPublicado('Formulário vencido E2E', {
      closesAt: passado(),
    });
    const resposta = await enviarResposta(
      form.id, respostaPadrao('participante-vencido'),
    );
    expect(resposta.statusCode).toBe(400);
    expect(resposta.json().error.code).toBe('INVALID_REQUEST');
    expect(resposta.json().error.message).toContain('prazo');

    const gravados = await withTenant(tenantA, (tx) => tx.select()
      .from(responses)
      .where(and(
        eq(responses.tenantId, tenantA),
        eq(responses.formId, form.id),
      )));
    expect(gravados).toHaveLength(0);
  });

  it('não expõe participante nem IP em respostas e relatório anônimos', async () => {
    const form = await formularioPublicado('Formulário anônimo E2E', {
      anonymous: true,
    });
    const chaveSecreta = 'anonimo-secreto-123456';
    const resposta = await enviarResposta(form.id, respostaPadrao(chaveSecreta));
    expect(resposta.statusCode).toBe(201);
    expect(resposta.json().anonymous).toBe(true);

    const listagem = await classixquestyApp.inject({
      method: 'GET',
      url: `${PREFIXO}/forms/${form.id}/responses`,
      headers: auth(tokenA),
    });
    expect(listagem.statusCode).toBe(200);
    expect(listagem.json()).toHaveLength(1);
    expect((listagem.json() as Array<{ participantKey: string }>)[0]?.participantKey)
      .toBe('[anonimo]');
    expect(JSON.stringify(listagem.json())).not.toContain(chaveSecreta);
    expectSemIp(listagem.json());

    const relatorio = await classixquestyApp.inject({
      method: 'GET',
      url: `${PREFIXO}/forms/${form.id}/report`,
      headers: auth(tokenA),
    });
    expect(relatorio.statusCode).toBe(200);
    expect(JSON.stringify(relatorio.json())).not.toContain(chaveSecreta);
    expectSemIp(relatorio.json());

    const gravados = await withTenant(tenantA, (tx) => tx.select()
      .from(responses)
      .where(and(
        eq(responses.tenantId, tenantA),
        eq(responses.formId, form.id),
      )));
    expect(gravados[0]?.participantKey).not.toBe(chaveSecreta);
    expect(gravados[0]?.anonymous).toBe(true);
  });

  it('aplica mínimo amostral de 5 no relatório', async () => {
    const form = await formularioPublicado('Formulário com amostra pequena E2E');
    const resposta = await enviarResposta(
      form.id, respostaPadrao('participante-amostra-1'),
    );
    expect(resposta.statusCode).toBe(201);

    const relatorio = await classixquestyApp.inject({
      method: 'GET',
      url: `${PREFIXO}/forms/${form.id}/report`,
      headers: auth(tokenA),
    });
    expect(relatorio.statusCode).toBe(200);
    const corpo = relatorio.json() as {
      total: number;
      minimoAmostral: number;
      porPergunta: Array<{
        key: string;
        distribuicao: Record<string, number> | null;
        motivo?: string;
      }>;
    };
    expect(corpo.total).toBe(1);
    expect(corpo.minimoAmostral).toBe(5);
    expect(corpo.porPergunta).toHaveLength(3);
    for (const pergunta of corpo.porPergunta) {
      expect(pergunta.distribuicao).toBeNull();
      expect(pergunta.motivo).toBe('amostra_insuficiente');
    }
  });

  it('registra eventos ao anonimizar e excluir respostas', async () => {
    const form = await formularioPublicado('Formulário LGPD E2E');
    const primeira = await enviarResposta(form.id, respostaPadrao('participante-lgpd-1'));
    const segunda = await enviarResposta(form.id, respostaPadrao('participante-lgpd-2'));
    expect(primeira.statusCode).toBe(201);
    expect(segunda.statusCode).toBe(201);
    const idPrimeira = (primeira.json() as { id: string }).id;
    const idSegunda = (segunda.json() as { id: string }).id;

    const anonimizada = await classixquestyApp.inject({
      method: 'POST',
      url: `${PREFIXO}/responses/${idPrimeira}/anonymize`,
      headers: auth(tokenA),
      payload: { actor: 'operador-lgpd' },
    });
    expect(anonimizada.statusCode).toBe(200);
    expect(anonimizada.json()).toEqual(expect.objectContaining({
      id: idPrimeira,
      anonymous: true,
      participantKey: '[anonimo]',
      consent: false,
    }));

    const excluida = await classixquestyApp.inject({
      method: 'POST',
      url: `${PREFIXO}/responses/${idSegunda}/exclude`,
      headers: auth(tokenA),
      payload: { actor: 'operador-lgpd', policy: 'delete' },
    });
    expect(excluida.statusCode).toBe(200);
    expect(excluida.json()).toEqual({
      excluida: true,
      politica: 'delete',
      id: idSegunda,
    });

    const eventosResposta = await withTenant(tenantA, (tx) => tx.select()
      .from(responseEvents)
      .where(and(
        eq(responseEvents.tenantId, tenantA),
        eq(responseEvents.responseId, idPrimeira),
      )));
    expect(eventosResposta.map((evento) => evento.type)).toContain('anonymized');

    const eventosFormulario = await withTenant(tenantA, (tx) => tx.select()
      .from(formEvents)
      .where(and(
        eq(formEvents.tenantId, tenantA),
        eq(formEvents.formId, form.id),
      )));
    const tipos = eventosFormulario.map((evento) => evento.type);
    expect(tipos).toContain('published');
    expect(tipos).toContain('response_excluded');

    const restantes = await classixquestyApp.inject({
      method: 'GET',
      url: `${PREFIXO}/forms/${form.id}/responses`,
      headers: auth(tokenA),
    });
    expect(restantes.json()).toHaveLength(1);
    expect((restantes.json() as Array<{ participantKey: string }>)[0]?.participantKey)
      .toBe('[anonimo]');
  });

  it('isolada por tenant e sem nenhuma capacidade a homologar executada', async () => {
    const form = await formularioPublicado('Formulário isolado por tenant E2E');
    await enviarResposta(form.id, respostaPadrao('participante-empresa-a'));

    const listagemB = await classixquestyApp.inject({
      method: 'GET',
      url: `${PREFIXO}/forms`,
      headers: auth(tokenB),
    });
    expect(listagemB.statusCode).toBe(200);
    expect((listagemB.json() as Array<{ id: string }>).some(
      (item) => item.id === form.id,
    )).toBe(false);

    const buscaB = await classixquestyApp.inject({
      method: 'GET',
      url: `${PREFIXO}/forms/${form.id}`,
      headers: auth(tokenB),
    });
    expect(buscaB.statusCode).toBe(404);
    expect(buscaB.json().error.code).toBe('NOT_FOUND');

    const respostasB = await classixquestyApp.inject({
      method: 'GET',
      url: `${PREFIXO}/forms/${form.id}/responses`,
      headers: auth(tokenB),
    });
    expect(respostasB.statusCode).toBe(404);

    const submissaoB = await enviarResposta(
      form.id, respostaPadrao('participante-empresa-b'), tokenB,
    );
    expect(submissaoB.statusCode).toBe(404);

    const webhook = await classixquestyApp.inject({
      method: 'POST',
      url: `${PREFIXO}/webhooks`,
      headers: auth(tokenB),
      payload: {},
    });
    expect(webhook.statusCode).toBe(404);

    expect(tenantB).not.toBe(tenantA);
    expect(await execucoesNaoHomologadas()).toEqual([]);
  });
});
