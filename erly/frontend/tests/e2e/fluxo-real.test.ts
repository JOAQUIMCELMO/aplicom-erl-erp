/**
 * E2E pronto: APLICOM Core e backend do ERLy reais, sem navegador fictício e
 * sem segredo no cliente. As credenciais determinísticas abaixo existem somente
 * no processo de teste — nunca no navegador.
 *
 * Antes de executar: cluster de teste na porta 55432, migrações do Core e do
 * banco `aplicom_erly` aplicadas. Nunca apontar esta suíte para produção.
 */
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app as coreApp } from '../../../../aplicom-core/src/server/app.js';
import {
  appCapabilities, appCredentials, appTenants, apps, capabilities, executions,
  quotaCounters, servicePermissions,
} from '../../../../aplicom-core/src/db/schema.js';
import { gerarCodigoTotp } from '../../../../aplicom-core/src/modules/auth/mfa.service.js';
import { hashSenha } from '../../../../aplicom-core/src/modules/auth/password.service.js';
import { janelaAtual } from '../../../../aplicom-core/src/modules/metering/quota.service.js';
import { adminDb, resetDb } from '../../../../aplicom-core/tests/helpers/db.js';
import { seedFase1 } from '../../../../aplicom-core/tests/helpers/seed.js';
import { limparCacheToken } from '../../../backend/src/core/cliente.js';
import { fecharBanco } from '../../../backend/src/db/client.js';
import { app as erlyApp } from '../../../backend/src/server/app.js';
import { resetErlyDb } from '../../../backend/tests/helpers/db.js';
import { criarClienteErly } from '../../src/api/erly.js';
import { ApiError } from '../../src/api/http.js';
import { criarCoreAuth } from '../../src/auth/core-auth.js';

const CORE_URL = 'http://127.0.0.1:55465';
const ERLY_URL = 'http://127.0.0.1:55466';

type Seed = Awaited<ReturnType<typeof seedFase1>>;
let s: Seed;
let token: string;
let conversaId: string;
let mensagemId: string;

async function garantirAcessoNoCore(): Promise<void> {
  const [app] = await adminDb.insert(apps).values({
    code: 'APLICOM_ERLY', name: 'ERLy',
  }).returning();
  await adminDb.insert(appTenants).values(
    [s.empresaA.id, s.empresaB.id].map((tenantId) => ({
      appId: app!.id, tenantId, enabledBy: app!.id,
    })),
  );
  await adminDb.insert(appCredentials).values({
    id: randomUUID(), appId: app!.id, tenantId: s.empresaA.id,
    clientId: process.env.APLICOM_CLIENT_ID!,
    secretHash: await hashSenha(process.env.APLICOM_CLIENT_SECRET!),
  });

  const [capacidade] = await adminDb.select().from(capabilities)
    .where(eq(capabilities.code, 'email.send')).limit(1);
  if (!capacidade) throw new Error('Capacidade email.send ausente no seed.');
  await adminDb.insert(servicePermissions).values({
    id: randomUUID(), tenantId: s.empresaA.id, appId: app!.id,
    capabilityId: capacidade.id, grantedBy: app!.id,
  });
  await adminDb.insert(appCapabilities).values({
    id: randomUUID(), appId: app!.id, capabilityId: capacidade.id,
  }).onConflictDoNothing();
  const { inicio, fim } = janelaAtual();
  await adminDb.insert(quotaCounters).values({
    id: randomUUID(), tenantId: s.empresaA.id, appId: app!.id,
    capabilityId: capacidade.id, windowStart: inicio, windowEnd: fim,
    used: 0, limitOverride: 1000,
  }).onConflictDoNothing();
}

beforeAll(async () => {
  await resetDb();
  s = await seedFase1();
  await garantirAcessoNoCore();
  await coreApp.listen({ host: '127.0.0.1', port: 55_465 });
  await resetErlyDb();
  await erlyApp.listen({ host: '127.0.0.1', port: 55_466 });
  limparCacheToken();

  const coreAuth = criarCoreAuth(CORE_URL);
  const login = await coreAuth.entrar(s.userEmail, s.userPassword, s.empresaA.id);
  expect(login.mfaRequerido).toBe(true);
  token = await coreAuth.verificarMfa(login.token, gerarCodigoTotp(s.mfaSecret));
  expect(token).not.toBe(login.token);
});

afterAll(async () => {
  await erlyApp.close();
  await coreApp.close();
  await fecharBanco();
  await adminDb.$client.end();
});

describe('frontend sobre Core e ERLy reais', () => {
  it('usa somente o token da pessoa e nunca publica modelo', async () => {
    const saude = await fetch(`${ERLY_URL}/health`);
    expect(saude.status).toBe(200);
    expect(await saude.json()).toMatchObject({ status: 'ok', app: 'APLICOM ERLy' });

    const cliente = criarClienteErly(ERLY_URL, token);
    expect(await cliente.modelos()).toMatchObject({
      modelos: [], situacao: 'sem_modelo_homologado',
    });
    expect(await cliente.metadadoPlanoCota()).toMatchObject({
      aplicativo: 'APLICOM AIDIA', plano: null, cota: null,
      situacao: 'nao_publicado_nesta_fatia',
    });
  });

  it('conversa com o manual oficial, com fonte declarada', async () => {
    const cliente = criarClienteErly(ERLY_URL, token);
    const conversa = await cliente.criarConversa('Dúvida sobre a AIDIA');
    conversaId = conversa.id;
    expect(conversa.status).toBe('aberta');

    const resposta = await cliente.enviarMensagem(conversaId, {
      conteudo: 'Como funciona a AIDIA?',
    });
    expect(resposta.resposta.texto).toContain('AIDIA');
    expect(resposta.resposta.fontes).toContain('aplicom-aidia/README.md');
    expect(resposta.resposta.modo).toBe('consulta_oficial');
    expect(resposta.resposta.situacao).toBe('fundamentado');
    expect(resposta.resposta.capacidade_ia).toBe('ai.completion');
    expect(resposta.resposta.situacao_ia).toBe('a_homologar');
    mensagemId = resposta.resposta.mensagem_id;

    const historico = await cliente.historico(conversaId);
    expect(historico).toHaveLength(2);
  });

  it('usa contexto do tenant, template aprovado e avaliação', async () => {
    const cliente = criarClienteErly(ERLY_URL, token);
    const documento = await cliente.criarDocumento({
      titulo: 'Guia interno', trecho: 'Somente dados autorizados.',
      origem: 'documentacao-oficial',
    });
    const comContexto = await cliente.enviarMensagem(conversaId, {
      conteudo: 'Explique o sistema', documentoIds: [documento.id],
    });
    expect(comContexto.contexto).toMatchObject([{
      documentId: documento.id, origem: 'documentacao-oficial',
      trecho: 'Somente dados autorizados.',
    }]);
    expect(comContexto.resposta.fontes).toContain('documentacao-oficial');

    const template = await cliente.criarTemplate({
      code: 'SAUDACAO', version: 1, body: 'Olá, {{nome}}!', variables: ['nome'],
    });
    await cliente.aprovarTemplate(template.id);
    await cliente.enviarMensagem(conversaId, {
      conteudo: 'Teste', templateId: template.id, variaveis: { nome: 'Maria' },
    });
    const historico = await cliente.historico(conversaId);
    expect(historico.some((item) => item.content === 'Olá, Maria!')).toBe(true);

    const avaliacao = await cliente.registrarAvaliacao({
      messageId: mensagemId, nota: 4, correcao: 'Completar fontes',
      motivo: 'Resposta parcial',
    });
    expect(avaliacao.nota).toBe(4);
    expect((await cliente.listarAvaliacoes(conversaId)).some((item) =>
      item.id === avaliacao.id)).toBe(true);
  });

  it('confirma bloqueio fail-closed e relatório idempotente via email.send', async () => {
    const cliente = criarClienteErly(ERLY_URL, token);
    const erro = await cliente.tentarCapacidade('ai.completion')
      .then(() => null).catch((valor: unknown) => valor);
    expect(erro).toBeInstanceOf(ApiError);
    expect((erro as ApiError).status).toBe(403);
    expect((erro as ApiError).code).toBe('CAPABILITY_NOT_PUBLISHED');
    expect((erro as ApiError).details).toBeNull();

    const relatorio = {
      conversationId: conversaId,
      recipient: 'usuario@empresa-a.com',
      subject: 'Relatório de avaliação',
      message: 'Avaliação da resposta do agente.',
      idempotencyKey: `relatorio-${randomUUID()}`,
    };
    const primeiro = await cliente.relatorio(relatorio);
    expect(primeiro.executionId).toBeTruthy();
    const repetido = await cliente.relatorio(relatorio);
    expect(repetido.reaproveitado).toBe(true);
    expect(repetido.executionId).toBe(primeiro.executionId);

    const total = await adminDb.select({ id: executions.id }).from(executions);
    expect(total.length).toBe(1);
  });

  it('aplica LGPD e encerra a sessão sem segredo no cliente', async () => {
    const cliente = criarClienteErly(ERLY_URL, token);
    const exportado = await cliente.privacidade('exportar');
    expect(exportado.tipo).toBe('exportar');
    expect(exportado.dados?.conversas.length).toBeGreaterThan(0);
    const resultado = await cliente.privacidade('anonimizar');
    expect(resultado.tipo).toBe('anonimizar');
    expect(await cliente.listarConversas()).toEqual([]);

    await cliente.definirPreferencia('densidade', 'confortavel');
    expect(await cliente.listarPreferencias()).toEqual([{
      chave: 'densidade', valor: 'confortavel',
    }]);
  });
});
