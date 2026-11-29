import { and, eq, isNull } from 'drizzle-orm';
import type { ErrorCode } from '@aplicom/base';
import { adminDb } from '../../db/client.js';
import {
  appCapabilities, apps, capabilities, connectorVersions, connectors,
  servicePermissions, tenants, tenantIntegrations,
} from '../../db/schema.js';
import type { ContextoPolitica, Decisao } from './types.js';

function negar(code: ErrorCode, motivo: string): Decisao {
  return { aprovado: false, motivos: [motivo], code };
}

/** Camada 1: regras do Core sobre o catálogo global (role administrativa). */
export async function avaliarRegras(ctx: ContextoPolitica): Promise<Decisao> {
  const [app] = await adminDb
    .select()
    .from(apps)
    .where(eq(apps.id, ctx.appUuid))
    .limit(1);
  if (!app || app.status !== 'active') {
    return negar('APP_NOT_ENABLED', 'app_inativo');
  }

  const [tenant] = await adminDb
    .select()
    .from(tenants)
    .where(eq(tenants.id, ctx.tenantId))
    .limit(1);
  if (!tenant || tenant.status !== 'active') {
    return negar('TENANT_SUSPENDED', 'tenant_suspenso');
  }

  const [cap] = await adminDb
    .select()
    .from(capabilities)
    .where(eq(capabilities.id, ctx.capabilityId))
    .limit(1);
  if (!cap) return negar('CAPABILITY_NOT_PUBLISHED', 'capability_inexistente');
  if (cap.status === 'suspended') {
    return negar('CAPABILITY_SUSPENDED', 'capability_suspensa');
  }
  if (cap.status !== 'published') {
    return negar('CAPABILITY_NOT_PUBLISHED', 'capability_nao_publicada');
  }

  const [permissao] = await adminDb
    .select({ id: servicePermissions.id })
    .from(servicePermissions)
    .where(
      and(
        eq(servicePermissions.tenantId, ctx.tenantId),
        eq(servicePermissions.appId, ctx.appUuid),
        eq(servicePermissions.capabilityId, ctx.capabilityId),
        isNull(servicePermissions.revokedAt),
        isNull(servicePermissions.deletedAt),
      ),
    )
    .limit(1);
  if (!permissao) return negar('NOT_ENTITLED', 'permissao_ausente');

  // Catálogo global (D19): app_capabilities não tem tenant_id e não está sob RLS.
  // O vínculo com o tenant é conferido na camada 2 por app_tenants.
  const [habilitada] = await adminDb
    .select({ id: appCapabilities.id })
    .from(appCapabilities)
    .where(
      and(
        eq(appCapabilities.appId, ctx.appUuid),
        eq(appCapabilities.capabilityId, ctx.capabilityId),
        eq(appCapabilities.status, 'active'),
      ),
    )
    .limit(1);
  if (!habilitada) return negar('NOT_ENTITLED', 'capability_nao_habilitada_ao_app');

  const [version] = await adminDb
    .select()
    .from(connectorVersions)
    .where(eq(connectorVersions.id, ctx.connectorVersionId))
    .limit(1);
  if (!version || version.status !== 'published') {
    return negar('CONNECTOR_INACTIVE', 'versao_nao_publicada');
  }

  const [connector] = await adminDb
    .select()
    .from(connectors)
    .where(eq(connectors.id, version.connectorId))
    .limit(1);
  if (!connector || connector.status !== 'active') {
    return negar('CONNECTOR_INACTIVE', 'conector_inativo');
  }

  const [integracao] = await adminDb
    .select({ id: tenantIntegrations.id })
    .from(tenantIntegrations)
    .where(
      and(
        eq(tenantIntegrations.tenantId, ctx.tenantId),
        eq(tenantIntegrations.connectorVersionId, version.id),
        eq(tenantIntegrations.status, 'active'),
        isNull(tenantIntegrations.deletedAt),
      ),
    )
    .limit(1);
  if (!integracao) {
    return negar('CONNECTOR_INACTIVE', 'integracao_inativa_no_tenant');
  }

  return { aprovado: true, motivos: [] };
}
