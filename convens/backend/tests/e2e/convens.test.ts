import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { capacidadeExecutavel } from '@aplicom/base';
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
  contactEvents, conversationEvents, emailOutbox, messages, notifications, orders,
} from '../../src/db/schema.js';
import { app as convensApp } from '../../src/server/app.js';
import { resetConvensDb } from '../helpers/db.js';

let s: Awaited<ReturnType<typeof seedFase1>>;
let tokenA: string;
let tokenB: string;

const PREFIXO = '/api/v1/convens';

function auth(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

async function criarContato(
  email: string,
  opcoes: { name?: string; consentimento?: boolean } = {},
) {
  const resposta = await convensApp.inject({
    method: 'POST',
    url: `${PREFIXO}/contacts`,
    headers: auth(tokenA),
    payload: {
      name: opcoes.name ?? 'Cliente de teste',
      email,
      phone: '+5511999999999',
      tipo: 'cliente',
      origem: 'atendimento-e2e',
      consentimento: opcoes.consentimento ?? true,
    },
  });
  expect(resposta.statusCode).toBe(201);
  return resposta.json();
}

async function criarConversa(contactId: string, assunto: string) {
  const resposta = await convensApp.inject({
    method: 'POST',
    url: `${PREFIXO}/conversations`,
    headers: auth(tokenA),
    payload: { contactId, channel: 'email', assunto },
  });
  expect(resposta.statusCode).toBe(201);
  return resposta.json();
}

async function criarItemCatalogo(
  sku: string,
  amountCents: number,
  available = true,
) {
  const resposta = await convensApp.inject({
    method: 'POST',
    url: `${PREFIXO}/catalog-items`,
    headers: auth(tokenA),
    payload: {
      sku,
      name: `Produto ${sku}`,
      amountCents,
      currency: 'BRL',
      available,
    },
  });
  expect(resposta.statusCode).toBe(201);
  return resposta.json();
}

/** Nenhuma capacidade a homologar pode aparecer na tabela de execuções. */
async function execucoesNaoHomologadas() {
  const todas = await adminDb.select().from(executions);
  return todas.filter((execucao) => {
    const codigo = execucao.capabilityCode ?? '';
    return codigo.startsWith('payment.') || codigo.startsWith('whatsapp.');
  });
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();

  const resposta = await coreApp.inject({
    method: 'POST',
    url: '/api/v1/auth/token',
    payload: {
      grant_type: 'client_credentials',
      client_id: s.convensClientId,
      client_secret: s.convensClientSecret,
    },
  });
  expect(resposta.statusCode).toBe(200);
  tokenA = resposta.json().access_token;

  tokenB = emitirToken({
    subjectType: 'user',
    subjectId: uuidv7(),
    appId: 'APLICOM_CONVENS',
    tenantId: s.empresaB.id,
    scope: 'full',
  });

  // O JWKS é buscado por HTTP pelo CONVENS; as demais chamadas usam inject.
  await coreApp.listen({ host: '127.0.0.1', port: 55_445 });
  await resetConvensDb();
  limparCacheToken();
});

afterAll(async () => {
  await convensApp.close();
  await coreApp.close();
  await fecharBanco();
});

describe('APLICOM CONVENS — fatia vertical com Core real', () => {
  it('expõe health sem token e recusa rota de contato sem token', async () => {
    const health = await convensApp.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', app: 'APLICOM_CONVENS' });

    const semToken = await convensApp.inject({
      method: 'GET', url: `${PREFIXO}/contacts`,
    });
    expect(semToken.statusCode).toBe(401);
    expect(semToken.json().error.code).toBe('UNAUTHORIZED');
    expect(semToken.json().error.message).toBeTruthy();
    expect(typeof semToken.json().trace_id).toBe('string');
  });

  it('cria contato com consentimento, dedupe por e-mail e vínculo por metadado', async () => {
    const contato = await criarContato('cliente.dedupe@exemplo.com');
    expect(contato).toEqual(expect.objectContaining({
      name: 'Cliente de teste',
      email: 'cliente.dedupe@exemplo.com',
      phone: '+5511999999999',
      tipo: 'cliente',
      origem: 'atendimento-e2e',
      oportunidadeRef: null,
      consentimento: true,
      anonimizado: false,
    }));
    expect(contato.id).toBeTruthy();
    expect(contato.createdAt).toBeTruthy();
    expect(contato.updatedAt).toBeTruthy();

    const repetido = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/contacts`,
      headers: auth(tokenA),
      payload: {
        name: 'Nome diferente',
        email: 'CLIENTE.DEDUPE@EXEMPLO.COM',
        phone: '+5511888888888',
        tipo: 'empresa_compradora',
        origem: 'outra-origem',
        consentimento: false,
      },
    });
    expect(repetido.statusCode).toBe(201);
    expect(repetido.json().id).toBe(contato.id);

    const lista = await convensApp.inject({
      method: 'GET', url: `${PREFIXO}/contacts`, headers: auth(tokenA),
    });
    expect((lista.json() as Array<{ email: string }>).filter(
      (item) => item.email === 'cliente.dedupe@exemplo.com',
    )).toHaveLength(1);

    const vinculo = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/contacts/${contato.id}/vincular-oportunidade`,
      headers: auth(tokenA),
      payload: { oportunidadeRef: 'OPORTUNIDADE-RCAFACIL-001', actor: 'operador-e2e' },
    });
    expect(vinculo.statusCode).toBe(200);
    expect(vinculo.json().oportunidadeRef).toBe('OPORTUNIDADE-RCAFACIL-001');

    const busca = await convensApp.inject({
      method: 'GET',
      url: `${PREFIXO}/contacts/${contato.id}`,
      headers: auth(tokenA),
    });
    expect(busca.json().oportunidadeRef).toBe('OPORTUNIDADE-RCAFACIL-001');

    // Vínculo é somente metadado: nenhuma capacidade foi executada no Core.
    expect(await execucoesNaoHomologadas()).toEqual([]);
  });

  it('anonimiza contato com redigência, consentimento false e evento anonymized', async () => {
    const contato = await criarContato('anonimo@exemplo.com', { name: 'Pessoa Original' });
    await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/contacts/${contato.id}/vincular-oportunidade`,
      headers: auth(tokenA),
      payload: { oportunidadeRef: 'OPORTUNIDADE-TEMP', actor: 'operador-e2e' },
    });

    const resposta = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/contacts/${contato.id}/anonimizar`,
      headers: auth(tokenA),
      payload: { actor: 'operador-e2e' },
    });
    expect(resposta.statusCode).toBe(200);
    expect(resposta.json()).toEqual(expect.objectContaining({
      id: contato.id,
      name: '[anonimizado]',
      email: `anonimizado+${contato.id}@invalido.local`,
      phone: '[anonimizado]',
      oportunidadeRef: null,
      consentimento: false,
      anonimizado: true,
    }));

    const eventos = await withTenant(s.empresaA.id, (tx) => tx
      .select()
      .from(contactEvents)
      .where(eq(contactEvents.contactId, contato.id)));
    expect(eventos.map((evento) => evento.type)).toContain('anonymized');
    expect(eventos.every((evento) => evento.actor === 'operador-e2e')).toBe(true);
  });

  it('registra conversa, atribuição, encerramento, eventos e tags com dedupe', async () => {
    const contato = await criarContato('conversa@exemplo.com');
    const conversa = await criarConversa(contato.id, 'Dúvida sobre pedido');
    expect(conversa).toEqual(expect.objectContaining({
      contactId: contato.id,
      channel: 'email',
      assunto: 'Dúvida sobre pedido',
      status: 'aberta',
      operator: null,
    }));

    const atribuida = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/conversations/${conversa.id}/assign`,
      headers: auth(tokenA),
      payload: { operator: 'operador-42', actor: 'supervisor-e2e' },
    });
    expect(atribuida.statusCode).toBe(200);
    expect(atribuida.json()).toEqual(expect.objectContaining({
      status: 'em_atendimento', operator: 'operador-42',
    }));

    const encerrada = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/conversations/${conversa.id}/close`,
      headers: auth(tokenA),
      payload: { actor: 'supervisor-e2e' },
    });
    expect(encerrada.statusCode).toBe(200);
    expect(encerrada.json().status).toBe('encerrada');

    const eventos = await convensApp.inject({
      method: 'GET',
      url: `${PREFIXO}/conversations/${conversa.id}/events`,
      headers: auth(tokenA),
    });
    expect(eventos.statusCode).toBe(200);
    expect((eventos.json() as Array<{ type: string; actor: string; createdAt: string }>)
      .map((evento) => evento.type)).toEqual(['assigned', 'closed']);
    expect(eventos.json().every(
      (evento: { actor: string; createdAt: string }) =>
        evento.actor === 'supervisor-e2e' && typeof evento.createdAt === 'string',
    )).toBe(true);

    const primeiraTag = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/conversations/${conversa.id}/tags`,
      headers: auth(tokenA),
      payload: { tag: 'urgente', actor: 'supervisor-e2e' },
    });
    expect(primeiraTag.statusCode).toBe(201);
    expect(primeiraTag.json()).toEqual(expect.objectContaining({
      conversationId: conversa.id, tag: 'urgente', actor: 'supervisor-e2e',
    }));

    const tagRepetida = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/conversations/${conversa.id}/tags`,
      headers: auth(tokenA),
      payload: { tag: 'urgente', actor: 'outro-ator' },
    });
    expect(tagRepetida.statusCode).toBe(201);
    expect(tagRepetida.json().id).toBe(primeiraTag.json().id);

    const tags = await convensApp.inject({
      method: 'GET',
      url: `${PREFIXO}/conversations/${conversa.id}/tags`,
      headers: auth(tokenA),
    });
    expect(tags.json()).toHaveLength(1);

    const noBanco = await withTenant(s.empresaA.id, (tx) => tx
      .select()
      .from(conversationEvents)
      .where(eq(conversationEvents.conversationId, conversa.id)));
    expect(noBanco.map((evento) => evento.type).sort()).toEqual(['assigned', 'closed']);
  });

  it('registra mensagem inbound e nega WhatsApp sem execution, mensagem ou mudança de status', async () => {
    expect(capacidadeExecutavel('whatsapp.send')).toBe(false);
    const contato = await criarContato('whatsapp@exemplo.com');
    const conversa = await criarConversa(contato.id, 'Conversa WhatsApp');

    const mensagem = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/conversations/${conversa.id}/messages`,
      headers: auth(tokenA),
      payload: { body: 'Recebi a mensagem do cliente.', actor: 'operador-e2e' },
    });
    expect(mensagem.statusCode).toBe(201);
    expect(mensagem.json()).toEqual(expect.objectContaining({
      conversationId: conversa.id,
      direction: 'inbound',
      body: 'Recebi a mensagem do cliente.',
      status: 'registrada',
    }));

    const bloqueio = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/conversations/${conversa.id}/enviar-whatsapp`,
      headers: auth(tokenA),
      // Corpo inválido de propósito: a rota deve negar antes de qualquer parse.
      payload: { message: 'não deve ser enviada', cardNumber: '4111111111111111' },
    });
    expect(bloqueio.statusCode).toBe(403);
    expect(bloqueio.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(bloqueio.json().error.message).toContain('homologação');
    expect(bloqueio.json().error.details.capability).toBe('whatsapp.send');

    const mensagens = await convensApp.inject({
      method: 'GET',
      url: `${PREFIXO}/conversations/${conversa.id}/messages`,
      headers: auth(tokenA),
    });
    expect(mensagens.json()).toHaveLength(1);
    const gravadas = await withTenant(s.empresaA.id, (tx) => tx
      .select().from(messages).where(eq(messages.conversationId, conversa.id)));
    expect(gravadas).toHaveLength(1);

    const busca = await convensApp.inject({
      method: 'GET',
      url: `${PREFIXO}/conversations/${conversa.id}`,
      headers: auth(tokenA),
    });
    expect(busca.json().status).toBe('aberta');
    expect(await execucoesNaoHomologadas()).toEqual([]);
  });

  it('notificar-email executa email.send, registra ids e não duplica na repetição', async () => {
    const contato = await criarContato('notificado@exemplo.com');
    const conversa = await criarConversa(contato.id, 'Aviso por e-mail');
    const chave = `convens-${conversa.id}-notify`;

    const primeiro = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/conversations/${conversa.id}/notificar-email`,
      headers: auth(tokenA),
      payload: { message: 'Aviso interno de atendimento.' },
    });
    expect(primeiro.statusCode).toBe(200);
    expect(primeiro.json()).toEqual(expect.objectContaining({
      execution_id: expect.any(String),
      trace_id: expect.any(String),
      enviado: true,
    }));

    const [execucao] = await adminDb.select().from(executions)
      .where(eq(executions.id, primeiro.json().execution_id));
    expect(execucao?.capabilityCode).toBe('email.send');
    expect(execucao?.status).toBe('completed');
    expect(execucao?.idempotencyKey).toBe(chave);
    expect(execucao?.traceId).toBe(primeiro.json().trace_id);

    const registros = await withTenant(s.empresaA.id, (tx) => tx
      .select().from(notifications)
      .where(eq(notifications.conversationId, conversa.id)));
    expect(registros).toHaveLength(1);
    expect(registros[0]?.idempotencyKey).toBe(chave);
    expect(registros[0]?.executionId).toBe(primeiro.json().execution_id);
    expect(registros[0]?.traceId).toBe(primeiro.json().trace_id);
    expect(registros[0]?.connectorVersion).toBe('1.0.0');

    const eventos = await withTenant(s.empresaA.id, (tx) => tx
      .select().from(emailOutbox)
      .where(eq(emailOutbox.idempotencyKey, chave)));
    expect(eventos).toHaveLength(1);
    expect(eventos[0]?.status).toBe('publicado');
    expect(eventos[0]?.executionId).toBe(primeiro.json().execution_id);

    const segundo = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/conversations/${conversa.id}/notificar-email`,
      headers: auth(tokenA),
      payload: { message: 'Outra mensagem, mesma conversa.' },
    });
    expect(segundo.statusCode).toBe(200);
    expect(segundo.json()).toEqual(primeiro.json());

    const aposRepeticao = await withTenant(s.empresaA.id, (tx) => tx
      .select().from(notifications)
      .where(eq(notifications.idempotencyKey, chave)));
    expect(aposRepeticao).toHaveLength(1);
    const execucoes = await adminDb.select().from(executions)
      .where(eq(executions.idempotencyKey, chave));
    expect(execucoes).toHaveLength(1);
  });

  it('dedupe catálogo por sku, altera disponibilidade e recusa sku indisponível', async () => {
    const primeiro = await criarItemCatalogo('SKU-CONVENS-007', 2_500);
    const repetido = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/catalog-items`,
      headers: auth(tokenA),
      payload: {
        sku: 'SKU-CONVENS-007',
        name: 'Nome divergente',
        amountCents: 99_999,
        currency: 'USD',
      },
    });
    expect(repetido.statusCode).toBe(201);
    expect(repetido.json().id).toBe(primeiro.id);

    const listaAntes = await convensApp.inject({
      method: 'GET', url: `${PREFIXO}/catalog-items`, headers: auth(tokenA),
    });
    expect((listaAntes.json() as Array<{ sku: string }>).filter(
      (item) => item.sku === 'SKU-CONVENS-007',
    )).toHaveLength(1);

    const indisponivel = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/catalog-items/${primeiro.id}/disponibilidade`,
      headers: auth(tokenA),
      payload: { available: false, actor: 'operador-e2e' },
    });
    expect(indisponivel.statusCode).toBe(200);
    expect(indisponivel.json().available).toBe(false);

    const contato = await criarContato('catalogo@exemplo.com');
    const conversa = await criarConversa(contato.id, 'Pedido com sku indisponível');
    const pedido = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/orders`,
      headers: auth(tokenA),
      payload: {
        conversationId: conversa.id,
        items: [{ sku: 'SKU-CONVENS-007', quantity: 1 }],
        actor: 'operador-e2e',
      },
    });
    expect(pedido.statusCode).toBe(400);
    expect(pedido.json().error.code).toBe('INVALID_REQUEST');

    const pedidos = await convensApp.inject({
      method: 'GET', url: `${PREFIXO}/orders`, headers: auth(tokenA),
    });
    expect((pedidos.json() as Array<{ conversationId: string }>).filter(
      (item) => item.conversationId === conversa.id,
    )).toEqual([]);
  });

  it('calcula total do pedido, dedupe por chave e nega charge sem execution', async () => {
    expect(capacidadeExecutavel('payment.charge')).toBe(false);
    await criarItemCatalogo('SKU-CONVENS-008A', 1_200);
    await criarItemCatalogo('SKU-CONVENS-008B', 350);
    const contato = await criarContato('pedido@exemplo.com');
    const conversa = await criarConversa(contato.id, 'Pedido da conversa');
    const chave = `convens-${conversa.id}-order`;
    const payload = {
      conversationId: conversa.id,
      items: [
        { sku: 'SKU-CONVENS-008A', quantity: 2 },
        { sku: 'SKU-CONVENS-008B', quantity: 1 },
      ],
      actor: 'operador-e2e',
    };

    const pedido = await convensApp.inject({
      method: 'POST', url: `${PREFIXO}/orders`, headers: auth(tokenA), payload,
    });
    expect(pedido.statusCode).toBe(201);
    expect(pedido.json()).toEqual(expect.objectContaining({
      conversationId: conversa.id,
      idempotencyKey: chave,
      totalCents: 2_750,
      currency: 'BRL',
      status: 'pending_homologacao',
      actor: 'operador-e2e',
    }));
    expect(pedido.json().items).toEqual([
      {
        sku: 'SKU-CONVENS-008A', name: 'Produto SKU-CONVENS-008A',
        quantity: 2, unitAmountCents: 1_200,
      },
      {
        sku: 'SKU-CONVENS-008B', name: 'Produto SKU-CONVENS-008B',
        quantity: 1, unitAmountCents: 350,
      },
    ]);

    const repetido = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/orders`,
      headers: auth(tokenA),
      payload: { ...payload, items: [{ sku: 'SKU-CONVENS-008A', quantity: 99 }] },
    });
    expect(repetido.statusCode).toBe(201);
    expect(repetido.json().id).toBe(pedido.json().id);
    expect(repetido.json().totalCents).toBe(2_750);

    const busca = await convensApp.inject({
      method: 'GET',
      url: `${PREFIXO}/orders/${pedido.json().id}`,
      headers: auth(tokenA),
    });
    expect(busca.statusCode).toBe(200);
    expect(busca.json().items).toHaveLength(2);

    const cobranca = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/orders/${pedido.json().id}/charge`,
      headers: auth(tokenA),
      payload: { cardNumber: '4111111111111111' },
    });
    expect(cobranca.statusCode).toBe(403);
    expect(cobranca.json().error.code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect(cobranca.json().error.message).toContain('homologação');
    expect(cobranca.json().error.details.capability).toBe('payment.charge');

    const inalterado = await withTenant(s.empresaA.id, (tx) => tx
      .select().from(orders)
      .where(and(
        eq(orders.id, pedido.json().id),
        eq(orders.status, 'pending_homologacao'),
      )));
    expect(inalterado).toHaveLength(1);
    expect(await execucoesNaoHomologadas()).toEqual([]);
  });

  it('token da empresa B não vê contatos nem conversas da empresa A', async () => {
    const contato = await criarContato('isolamento@exemplo.com');
    const conversa = await criarConversa(contato.id, 'Conversa isolada');

    const contatosB = await convensApp.inject({
      method: 'GET', url: `${PREFIXO}/contacts`, headers: auth(tokenB),
    });
    expect(contatosB.statusCode).toBe(200);
    expect(contatosB.json()).toEqual([]);

    const conversasB = await convensApp.inject({
      method: 'GET', url: `${PREFIXO}/conversations`, headers: auth(tokenB),
    });
    expect(conversasB.statusCode).toBe(200);
    expect(conversasB.json()).toEqual([]);

    const contatoB = await convensApp.inject({
      method: 'GET',
      url: `${PREFIXO}/contacts/${contato.id}`,
      headers: auth(tokenB),
    });
    expect(contatoB.statusCode).toBe(404);

    const conversaB = await convensApp.inject({
      method: 'GET',
      url: `${PREFIXO}/conversations/${conversa.id}`,
      headers: auth(tokenB),
    });
    expect(conversaB.statusCode).toBe(404);

    // O mesmo e-mail em outro tenant é um contato distinto, não um vazamento.
    const proprioB = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/contacts`,
      headers: auth(tokenB),
      payload: {
        name: 'Contato B',
        email: 'isolamento@exemplo.com',
        phone: '+5511777777777',
        tipo: 'cliente',
        origem: 'tenant-b',
        consentimento: true,
      },
    });
    expect(proprioB.statusCode).toBe(201);
    expect(proprioB.json().id).not.toBe(contato.id);

    const contatosA = await convensApp.inject({
      method: 'GET', url: `${PREFIXO}/contacts`, headers: auth(tokenA),
    });
    expect((contatosA.json() as Array<{ id: string }>).some(
      (item) => item.id === proprioB.json().id,
    )).toBe(false);
  });

  it('não expõe webhooks e nenhuma capacidade a homologar foi chamada', async () => {
    const webhook = await convensApp.inject({
      method: 'POST',
      url: `${PREFIXO}/webhooks`,
      headers: auth(tokenA),
      payload: { event: 'message.delivered' },
    });
    expect(webhook.statusCode).toBe(404);

    expect(capacidadeExecutavel('whatsapp.send')).toBe(false);
    expect(capacidadeExecutavel('payment.charge')).toBe(false);
    expect(await execucoesNaoHomologadas()).toEqual([]);
  });
});
