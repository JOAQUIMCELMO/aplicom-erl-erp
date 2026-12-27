import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { adminDb } from './db.js';
import {
  tenants, apps, appTenants, users, appCredentials, providers,
  serviceCategories, services, serviceFunctions, capabilities,
  connectors, connectorVersions, connectorOperations, connectorConfigurations,
  tenantIntegrations, plans, tenantPlans, servicePlans, servicePermissions,
  appCapabilities, quotaCounters, userMfa,
} from '../../src/db/schema.js';
import { gerarSecretTotp } from '../../src/modules/auth/mfa.service.js';
import { hashSenha } from '../../src/modules/auth/password.service.js';
import { criptografarSecreto } from '../../src/modules/connectors/secret-provider.js';
import { janelaAtual } from '../../src/modules/metering/quota.service.js';

const hash = (texto: string): string =>
  createHash('sha256').update(texto).digest('hex');

export async function seedFase1() {
  const [empresaA] = await adminDb.insert(tenants).values({
    slug: 'empresa-a', name: 'Empresa A',
  }).returning();
  const [empresaB] = await adminDb.insert(tenants).values({
    slug: 'empresa-b', name: 'Empresa B',
  }).returning();

  const [rcafacil] = await adminDb.insert(apps).values({
    code: 'APLICOM_RCAFACIL', name: 'RCAFácil',
  }).returning();

  const [erlmail] = await adminDb.insert(apps).values({
    code: 'ERLMAIL', name: 'ERLMail',
  }).returning();

  const [erlpay] = await adminDb.insert(apps).values({
    code: 'ERLPAY', name: 'ERLPay',
  }).returning();

  const [convens] = await adminDb.insert(apps).values({
    code: 'APLICOM_CONVENS', name: 'CONVENS',
  }).returning();

  const [erlquesty] = await adminDb.insert(apps).values({
    code: 'ERLQUESTY', name: 'ERLQuesty',
  }).returning();

  const [erlpresto] = await adminDb.insert(apps).values({
    code: 'ERLPRESTO', name: 'ERLPresto',
  }).returning();

  const [oficina] = await adminDb.insert(apps).values({
    code: 'APLICOM_OFICINA', name: 'OFICINA',
  }).returning();

  const [iavendai] = await adminDb.insert(apps).values({
    code: 'APLICOM_IAVENDAI', name: 'IAVENDAI',
  }).returning();

  const [webnetshop] = await adminDb.insert(apps).values({
    code: 'WEBNETSHOP', name: 'WEBNETSHOP',
  }).returning();

  const [erlog] = await adminDb.insert(apps).values({
    code: 'ERLOG', name: 'ERLog',
  }).returning();

  await adminDb.insert(appTenants).values([
    { appId: rcafacil.id, tenantId: empresaA.id, enabledBy: rcafacil.id },
    { appId: rcafacil.id, tenantId: empresaB.id, enabledBy: rcafacil.id },
    { appId: erlmail.id, tenantId: empresaA.id, enabledBy: erlmail.id },
    { appId: erlmail.id, tenantId: empresaB.id, enabledBy: erlmail.id },
    { appId: erlpay.id, tenantId: empresaA.id, enabledBy: erlpay.id },
    { appId: erlpay.id, tenantId: empresaB.id, enabledBy: erlpay.id },
    { appId: convens.id, tenantId: empresaA.id, enabledBy: convens.id },
    { appId: convens.id, tenantId: empresaB.id, enabledBy: convens.id },
    { appId: erlquesty.id, tenantId: empresaA.id, enabledBy: erlquesty.id },
    { appId: erlquesty.id, tenantId: empresaB.id, enabledBy: erlquesty.id },
    { appId: erlpresto.id, tenantId: empresaA.id, enabledBy: erlpresto.id },
    { appId: erlpresto.id, tenantId: empresaB.id, enabledBy: erlpresto.id },
    { appId: oficina.id, tenantId: empresaA.id, enabledBy: oficina.id },
    { appId: oficina.id, tenantId: empresaB.id, enabledBy: oficina.id },
    { appId: iavendai.id, tenantId: empresaA.id, enabledBy: iavendai.id },
    { appId: iavendai.id, tenantId: empresaB.id, enabledBy: iavendai.id },
    { appId: webnetshop.id, tenantId: empresaA.id, enabledBy: webnetshop.id },
    { appId: webnetshop.id, tenantId: empresaB.id, enabledBy: webnetshop.id },
    { appId: erlog.id, tenantId: empresaA.id, enabledBy: erlog.id },
    { appId: erlog.id, tenantId: empresaB.id, enabledBy: erlog.id },
  ]);

  const [usuario] = await adminDb.insert(users).values({
    tenantId: empresaA.id,
    email: 'usuario@empresa-a.com',
    name: 'Usuário A',
    passwordHash: await hashSenha('senha-teste'),
    mfaEnabled: true,
  }).returning();

  const mfaSecret = gerarSecretTotp();
  await adminDb.insert(userMfa).values({
    tenantId: empresaA.id,
    userId: usuario.id,
    secretEncrypted: criptografarSecreto({ secret: mfaSecret }, empresaA.id),
    enabledAt: new Date(),
  });

  await adminDb.insert(appCredentials).values([
    {
      appId: rcafacil.id,
      tenantId: empresaA.id,
      clientId: 'rcafacil.empresa-a',
      secretHash: await hashSenha('segredo-teste'),
    },
    {
      appId: erlmail.id,
      tenantId: empresaA.id,
      clientId: 'erlmail.empresa-a',
      secretHash: await hashSenha('segredo-teste'),
    },
    {
      appId: erlpay.id,
      tenantId: empresaA.id,
      clientId: 'erlpay.empresa-a',
      secretHash: await hashSenha('segredo-teste'),
    },
    {
      appId: convens.id,
      tenantId: empresaA.id,
      clientId: 'convens.empresa-a',
      secretHash: await hashSenha('segredo-teste'),
    },
    {
      appId: erlquesty.id,
      tenantId: empresaA.id,
      clientId: 'erlquesty.empresa-a',
      secretHash: await hashSenha('segredo-teste'),
    },
    {
      appId: erlpresto.id,
      tenantId: empresaA.id,
      clientId: 'erlpresto.empresa-a',
      secretHash: await hashSenha('segredo-teste'),
    },
    {
      appId: oficina.id,
      tenantId: empresaA.id,
      clientId: 'oficina.empresa-a',
      secretHash: await hashSenha('segredo-teste'),
    },
    {
      appId: iavendai.id,
      tenantId: empresaA.id,
      clientId: 'iavendai.empresa-a',
      secretHash: await hashSenha('segredo-teste'),
    },
    {
      appId: webnetshop.id,
      tenantId: empresaA.id,
      clientId: 'webnetshop.empresa-a',
      secretHash: await hashSenha('segredo-teste'),
    },
    {
      appId: erlog.id,
      tenantId: empresaA.id,
      clientId: 'erlog.empresa-a',
      secretHash: await hashSenha('segredo-teste'),
    },
  ]);

  const [provider] = await adminDb.insert(providers).values({
    code: 'ERL', name: 'E R L TECNOLOGIAS', kind: 'erl',
  }).returning();

  const [categoria] = await adminDb.insert(serviceCategories).values({
    code: 'comunicacao', name: 'Comunicação',
  }).returning();

  const [servico] = await adminDb.insert(services).values({
    code: 'email',
    categoryId: categoria.id,
    universalidade: 'universal',
    promotedBy: rcafacil.id,
    promotedAt: new Date(),
  }).returning();

  const [funcao] = await adminDb.insert(serviceFunctions).values({
    serviceId: servico.id, code: 'send', name: 'Enviar',
  }).returning();

  const [capability] = await adminDb.insert(capabilities).values({
    serviceId: servico.id,
    functionId: funcao.id,
    code: 'email.send',
    status: 'published',
    promotedBy: rcafacil.id,
    promotedAt: new Date(),
  }).returning();

  const [conector] = await adminDb.insert(connectors).values({
    code: 'demo_echo',
    providerId: provider.id,
    type: 'internal',
    authType: 'none',
    status: 'active',
  }).returning();

  const [versao] = await adminDb.insert(connectorVersions).values({
    connectorId: conector.id,
    version: '1.0.0',
    manifest: { environment: 'demo', deterministic: true },
    checksum: hash('demo-echo-manifest'),
    publishedAt: new Date(),
    publishedBy: rcafacil.id,
    status: 'published',
  }).returning();

  await adminDb.update(connectors)
    .set({ currentVersionId: versao.id })
    .where(eq(connectors.id, conector.id));

  await adminDb.insert(connectorOperations).values({
    connectorVersionId: versao.id,
    capabilityId: capability.id,
    code: 'echo',
    inputSchema: {
      type: 'object',
      required: ['message'],
      properties: { message: { type: 'string', minLength: 1, maxLength: 4096 } },
    },
    outputSchema: { type: 'object', properties: { echo: { type: 'string' } } },
    timeoutMs: 2000,
    retryPolicy: { attempts: 2, backoffMs: 100 },
    idempotencyRequired: true,
  });

  await adminDb.insert(connectorConfigurations).values({
    connectorVersionId: versao.id, config: {}, secretRefs: [],
  });

  await adminDb.insert(tenantIntegrations).values({
    tenantId: empresaA.id,
    connectorVersionId: versao.id,
    status: 'active',
    enabledBy: rcafacil.id,
  });

  const [plano] = await adminDb.insert(plans).values({
    code: 'basico', name: 'Básico', priceCents: 9900,
  }).returning();

  await adminDb.insert(servicePlans).values({
    planId: plano.id,
    capabilityId: capability.id,
    includedLimit: 1000,
    costInternalCents: 7,
    chargeAllocatedCents: 10,
  });

  await adminDb.insert(tenantPlans).values({
    tenantId: empresaA.id, planId: plano.id, startsAt: new Date(),
  });

  await adminDb.insert(servicePermissions).values([
    {
      tenantId: empresaA.id,
      appId: rcafacil.id,
      capabilityId: capability.id,
      grantedBy: rcafacil.id,
    },
    {
      tenantId: empresaA.id,
      appId: erlpay.id,
      capabilityId: capability.id,
      grantedBy: erlpay.id,
    },
    {
      tenantId: empresaA.id,
      appId: convens.id,
      capabilityId: capability.id,
      grantedBy: convens.id,
    },
    {
      tenantId: empresaA.id,
      appId: erlquesty.id,
      capabilityId: capability.id,
      grantedBy: erlquesty.id,
    },
    {
      tenantId: empresaA.id,
      appId: erlpresto.id,
      capabilityId: capability.id,
      grantedBy: erlpresto.id,
    },
    {
      tenantId: empresaA.id,
      appId: oficina.id,
      capabilityId: capability.id,
      grantedBy: oficina.id,
    },
    {
      tenantId: empresaA.id,
      appId: iavendai.id,
      capabilityId: capability.id,
      grantedBy: iavendai.id,
    },
    {
      tenantId: empresaA.id,
      appId: webnetshop.id,
      capabilityId: capability.id,
      grantedBy: webnetshop.id,
    },
    {
      tenantId: empresaA.id,
      appId: erlog.id,
      capabilityId: capability.id,
      grantedBy: erlog.id,
    },
  ]);

  await adminDb.insert(appCapabilities).values([
    { appId: rcafacil.id, capabilityId: capability.id },
    { appId: erlpay.id, capabilityId: capability.id },
    { appId: convens.id, capabilityId: capability.id },
    { appId: erlquesty.id, capabilityId: capability.id },
    { appId: erlpresto.id, capabilityId: capability.id },
    { appId: oficina.id, capabilityId: capability.id },
    { appId: iavendai.id, capabilityId: capability.id },
    { appId: webnetshop.id, capabilityId: capability.id },
    { appId: erlog.id, capabilityId: capability.id },
  ]);

  const janela = janelaAtual();
  await adminDb.insert(quotaCounters).values([
    {
      tenantId: empresaA.id,
      appId: rcafacil.id,
      capabilityId: capability.id,
      windowStart: janela.inicio,
      windowEnd: janela.fim,
      used: 0,
    },
    {
      tenantId: empresaA.id,
      appId: erlpay.id,
      capabilityId: capability.id,
      windowStart: janela.inicio,
      windowEnd: janela.fim,
      used: 0,
    },
    {
      tenantId: empresaA.id,
      appId: convens.id,
      capabilityId: capability.id,
      windowStart: janela.inicio,
      windowEnd: janela.fim,
      used: 0,
    },
    {
      tenantId: empresaA.id,
      appId: erlquesty.id,
      capabilityId: capability.id,
      windowStart: janela.inicio,
      windowEnd: janela.fim,
      used: 0,
    },
    {
      tenantId: empresaA.id,
      appId: erlpresto.id,
      capabilityId: capability.id,
      windowStart: janela.inicio,
      windowEnd: janela.fim,
      used: 0,
    },
    {
      tenantId: empresaA.id,
      appId: oficina.id,
      capabilityId: capability.id,
      windowStart: janela.inicio,
      windowEnd: janela.fim,
      used: 0,
    },
    {
      tenantId: empresaA.id,
      appId: iavendai.id,
      capabilityId: capability.id,
      windowStart: janela.inicio,
      windowEnd: janela.fim,
      used: 0,
    },
    {
      tenantId: empresaA.id,
      appId: webnetshop.id,
      capabilityId: capability.id,
      windowStart: janela.inicio,
      windowEnd: janela.fim,
      used: 0,
    },
    {
      tenantId: empresaA.id,
      appId: erlog.id,
      capabilityId: capability.id,
      windowStart: janela.inicio,
      windowEnd: janela.fim,
      used: 0,
    },
  ]);

  // Catálogo do conector de teste A08: versão publicada 1.0.0, implementação
  // registrada na suíte devolve 9.9.9. Nenhuma sobrescrita de registry.
  const [funcaoProbe] = await adminDb.insert(serviceFunctions).values({
    serviceId: servico.id, code: 'version_probe', name: 'Sonda de versão',
  }).returning();

  const [capabilityProbe] = await adminDb.insert(capabilities).values({
    serviceId: servico.id,
    functionId: funcaoProbe.id,
    code: 'email.version_probe',
    status: 'published',
    promotedBy: rcafacil.id,
    promotedAt: new Date(),
  }).returning();

  const [connectorProbe] = await adminDb.insert(connectors).values({
    code: 'demo_version_probe',
    providerId: provider.id,
    type: 'internal',
    authType: 'none',
    status: 'active',
  }).returning();

  const [versaoProbe] = await adminDb.insert(connectorVersions).values({
    connectorId: connectorProbe.id,
    version: '1.0.0',
    manifest: { environment: 'probe', deterministic: true },
    checksum: hash('demo-version-probe-manifest'),
    publishedAt: new Date(),
    publishedBy: rcafacil.id,
    status: 'published',
  }).returning();

  await adminDb.update(connectors)
    .set({ currentVersionId: versaoProbe.id })
    .where(eq(connectors.id, connectorProbe.id));

  await adminDb.insert(connectorOperations).values({
    connectorVersionId: versaoProbe.id,
    capabilityId: capabilityProbe.id,
    code: 'probe',
    inputSchema: {
      type: 'object',
      required: ['message'],
      properties: { message: { type: 'string', minLength: 1, maxLength: 4096 } },
    },
    outputSchema: { type: 'object', properties: { echo: { type: 'string' } } },
    timeoutMs: 50,
    retryPolicy: { attempts: 2, backoffMs: 100 },
    idempotencyRequired: true,
  });

  await adminDb.insert(connectorConfigurations).values({
    connectorVersionId: versaoProbe.id, config: {}, secretRefs: [],
  });

  await adminDb.insert(tenantIntegrations).values({
    tenantId: empresaA.id,
    connectorVersionId: versaoProbe.id,
    status: 'active',
    enabledBy: rcafacil.id,
  });

  await adminDb.insert(servicePlans).values({
    planId: plano.id,
    capabilityId: capabilityProbe.id,
    includedLimit: 1000,
    costInternalCents: 7,
    chargeAllocatedCents: 10,
  });

  await adminDb.insert(servicePermissions).values({
    tenantId: empresaA.id,
    appId: rcafacil.id,
    capabilityId: capabilityProbe.id,
    grantedBy: rcafacil.id,
  });

  await adminDb.insert(appCapabilities).values({
    appId: rcafacil.id, capabilityId: capabilityProbe.id,
  });

  await adminDb.insert(quotaCounters).values({
    tenantId: empresaA.id,
    appId: rcafacil.id,
    capabilityId: capabilityProbe.id,
    windowStart: janela.inicio,
    windowEnd: janela.fim,
    used: 0,
  });

  return {
    empresaA, empresaB, rcafacil, erlmail, erlpay, convens, erlquesty, erlpresto, oficina,
    iavendai, webnetshop, erlog, usuario, capability, versao, capabilityProbe,
    clientId: 'rcafacil.empresa-a',
    clientSecret: 'segredo-teste',
    erlmailClientId: 'erlmail.empresa-a',
    erlmailClientSecret: 'segredo-teste',
    erlpayClientId: 'erlpay.empresa-a',
    erlpayClientSecret: 'segredo-teste',
    convensClientId: 'convens.empresa-a',
    convensClientSecret: 'segredo-teste',
    erlquestyClientId: 'erlquesty.empresa-a',
    erlquestyClientSecret: 'segredo-teste',
    erlprestoClientId: 'erlpresto.empresa-a',
    erlprestoClientSecret: 'segredo-teste',
    oficinaClientId: 'oficina.empresa-a',
    oficinaClientSecret: 'segredo-teste',
    iavendaiClientId: 'iavendai.empresa-a',
    iavendaiClientSecret: 'segredo-teste',
    webnetshopClientId: 'webnetshop.empresa-a',
    webnetshopClientSecret: 'segredo-teste',
    erlogClientId: 'erlog.empresa-a',
    erlogClientSecret: 'segredo-teste',
    userEmail: 'usuario@empresa-a.com',
    userPassword: 'senha-teste',
    mfaSecret,
  };
}
