import { comporDecisao } from '@aplicom/base';
import * as rulesLayer from './rules.layer.js';
import * as tablesLayer from './tables.layer.js';
import * as divergencias from './disagreement.service.js';
import type { ContextoPolitica, Decisao } from './types.js';

/**
 * O Core avalia as duas camadas com banco; a regra de composição é do motor.
 * Em divergência, nega e registra (UM-007).
 */
export async function avaliarPDP(ctx: ContextoPolitica): Promise<Decisao> {
  const regras = await rulesLayer.avaliarRegras(ctx);
  const tabelas = await tablesLayer.avaliarTabelas(ctx);
  const decisao = comporDecisao(regras, tabelas);

  if (decisao.divergencia) {
    await divergencias.registrarDivergencia({ ctx, regras, tabelas });
  }

  return decisao;
}
