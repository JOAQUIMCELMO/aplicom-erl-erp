import { tenantDb } from '../../db/tenant-transaction.js';
import { pdpDisagreements } from '../../db/schema.js';
import { newId } from '../../shared/ids.js';
import type { ContextoPolitica, Decisao } from './types.js';

/** D7: em desacordo, negar e registrar para investigação. */
export async function registrarDivergencia(input: {
  ctx: ContextoPolitica;
  regras: Decisao;
  tabelas: Decisao;
}): Promise<void> {
  await tenantDb(input.ctx.tenantId, async (tx) => {
    await tx.insert(pdpDisagreements).values({
      id: newId(),
      tenantId: input.ctx.tenantId,
      layer1Result: input.regras.aprovado ? 'approved' : 'denied',
      layer2Result: input.tabelas.aprovado ? 'approved' : 'denied',
      reasons: [...input.regras.motivos, ...input.tabelas.motivos],
    });
  });
}
