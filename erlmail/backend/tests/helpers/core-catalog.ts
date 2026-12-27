import { and, eq, isNull } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { adminDb } from '../../../../aplicom-core/tests/helpers/db.js';
import {
  appCapabilities, capabilities, connectorOperations, connectors,
  connectorVersions, plans, serviceFunctions, servicePermissions,
  servicePlans, services, tenantIntegrations, quotaCounters,
} from '../../../../aplicom-core/src/db/schema.js';
import { janelaAtual } from '../../../../aplicom-core/src/modules/metering/quota.service.js';

export const CAPABILITY = 'email.inbox_sync';
export const CONNECTOR = 'imap_readonly';

export interface CatalogoInboxSync {
  capabilityId: string;
  connectorVersionId: string;
}

/**
 * Fixture exclusiva do banco de teste: cria o catálogo de `email.inbox_sync`
 * apontando para o conector IMAP real. Não publica nada em produção.
 *
 * O estado nasce `draft` e SEM concessões (app_capabilities, permissão,
 * integração, cota): assim as duas camadas do PDP negam juntas e o Core
 * devolve `CAPABILITY_NOT_PUBLISHED` em vez de divergência entre camadas.
 * A liberação é um ato explícito de teste em `habilitarInboxSync`.
 */
export async function criarCatalogoInboxSync(input: {
  appId: string;
}): Promise<CatalogoInboxSync> {
  const [servico] = await adminDb
    .select()
    .from(services)
    .where(and(eq(services.code, 'email'), isNull(services.deletedAt)))
    .limit(1);
  if (!servico) throw new Error('Serviço email ausente no seed.');

  const [funcao] = await adminDb.insert(serviceFunctions).values({
    serviceId: servico.id,
    code: 'inbox_sync',
    name: 'Sincronizar caixa de entrada',
  }).returning();

  const [capability] = await adminDb.insert(capabilities).values({
    serviceId: servico.id,
    functionId: funcao.id,
    code: CAPABILITY,
    status: 'draft',
    promotedBy: input.appId,
    promotedAt: null,
  }).returning();

  const [conector] = await adminDb.insert(connectors).values({
    code: CONNECTOR,
    type: 'internal',
    authType: 'none',
    status: 'active',
  }).returning();

  const [versao] = await adminDb.insert(connectorVersions).values({
    connectorId: conector.id,
    version: '1.0.0',
    manifest: { environment: 'imap', readonly: true },
    checksum: 'imap-readonly-manifest',
    publishedAt: new Date(),
    publishedBy: input.appId,
    status: 'published',
  }).returning();

  await adminDb.update(connectors)
    .set({ currentVersionId: versao.id })
    .where(eq(connectors.id, conector.id));

  await adminDb.insert(connectorOperations).values({
    connectorVersionId: versao.id,
    capabilityId: capability.id,
    code: 'read_inbox',
    inputSchema: {
      type: 'object',
      required: ['host', 'port', 'secure', 'username', 'secretRef'],
      properties: {
        host: { type: 'string' },
        port: { type: 'integer' },
        secure: { type: 'boolean' },
        username: { type: 'string' },
        secretRef: { type: 'string' },
        mailbox: { type: 'string' },
        startUid: { type: 'integer' },
        limit: { type: 'integer' },
      },
      additionalProperties: false,
    },
    outputSchema: { type: 'object' },
    timeoutMs: 15_000,
    retryPolicy: { attempts: 1, backoffMs: 0 },
    idempotencyRequired: true,
  });

  // O plano é exigido pela resolução do catálogo mesmo em draft.
  const [plano] = await adminDb
    .select()
    .from(plans)
    .where(and(eq(plans.code, 'basico'), isNull(plans.deletedAt)))
    .limit(1);
  if (!plano) throw new Error('Plano básico ausente no seed.');

  await adminDb.insert(servicePlans).values({
    planId: plano.id,
    capabilityId: capability.id,
    includedLimit: 1000,
    costInternalCents: 0,
    chargeAllocatedCents: 0,
  });

  return { capabilityId: capability.id, connectorVersionId: versao.id };
}

/**
 * Ato explícito de teste: publica a capacidade e concede as autorizações
 * apenas no banco de teste. Em produção a publicação continua sendo ato da ERL.
 */
export async function habilitarInboxSync(input: {
  catalogo: CatalogoInboxSync;
  tenantId: string;
  appId: string;
}): Promise<void> {
  const { capabilityId, connectorVersionId } = input.catalogo;

  await adminDb.update(capabilities).set({
    status: 'published',
    promotedAt: new Date(),
  }).where(eq(capabilities.id, capabilityId));

  await adminDb.insert(appCapabilities).values({
    appId: input.appId,
    capabilityId,
    status: 'active',
  });

  await adminDb.insert(servicePermissions).values({
    tenantId: input.tenantId,
    appId: input.appId,
    capabilityId,
    grantedBy: input.appId,
  });

  await adminDb.insert(tenantIntegrations).values({
    tenantId: input.tenantId,
    connectorVersionId,
    status: 'active',
    enabledBy: input.appId,
  });

  const janela = janelaAtual();
  await adminDb.insert(quotaCounters).values({
    id: uuidv7(),
    tenantId: input.tenantId,
    appId: input.appId,
    capabilityId,
    windowStart: janela.inicio,
    windowEnd: janela.fim,
    used: 0,
  });
}
