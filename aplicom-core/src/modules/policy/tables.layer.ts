import { and, eq, isNull } from 'drizzle-orm';
import { tenantDb } from '../../db/tenant-transaction.js';
import {
  appTenants, quotaCounters, servicePermissions, tenantIntegrations,
} from '../../db/schema.js';
import { janelaAtual } from '../metering/quota.service.js';
import type { ContextoPolitica, Decisao } from './types.js';
import { injectarDivergencia } from './fault-injection.js';

function negar(motivo: string): Decisao {
  return { aprovado: false, motivos: [motivo], code: 'NOT_ENTITLED' };
}

/**
 * Camada 2: conferência exclusiva sobre tabelas com tenant_id sob RLS.
 * O catálogo global (app_capabilities, connector_versions) é da camada 1.
 * Sem app.current_tenant, cada consulta devolve zero linhas — fail-closed.
 */
export async function avaliarTabelas(ctx: ContextoPolitica): Promise<Decisao> {
  if (injectarDivergencia(ctx.parameters)) {
    return negar('simulacao_homologacao_divergencia');
  }

  return tenantDb(ctx.tenantId, async (tx) => {
    const [permissao] = await tx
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
    if (!permissao) return negar('rls_sem_permissao');

    const [vinculo] = await tx
      .select({ id: appTenants.id })
      .from(appTenants)
      .where(
        and(
          eq(appTenants.tenantId, ctx.tenantId),
          eq(appTenants.appId, ctx.appUuid),
          eq(appTenants.status, 'active'),
        ),
      )
      .limit(1);
    if (!vinculo) return negar('rls_app_nao_habilitado_no_tenant');

    const [integracao] = await tx
      .select({ id: tenantIntegrations.id })
      .from(tenantIntegrations)
      .where(
        and(
          eq(tenantIntegrations.tenantId, ctx.tenantId),
          eq(tenantIntegrations.connectorVersionId, ctx.connectorVersionId),
          eq(tenantIntegrations.status, 'active'),
          isNull(tenantIntegrations.deletedAt),
        ),
      )
      .limit(1);
    if (!integracao) return negar('rls_integracao_inativa');

    const { inicio } = janelaAtual();
    const [counter] = await tx
      .select({ id: quotaCounters.id })
      .from(quotaCounters)
      .where(
        and(
          eq(quotaCounters.tenantId, ctx.tenantId),
          eq(quotaCounters.appId, ctx.appUuid),
          eq(quotaCounters.capabilityId, ctx.capabilityId),
          eq(quotaCounters.windowStart, inicio),
        ),
      )
      .limit(1);
    if (!counter) return negar('rls_sem_contador_de_quota');

    return { aprovado: true, motivos: [] };
  });
}
