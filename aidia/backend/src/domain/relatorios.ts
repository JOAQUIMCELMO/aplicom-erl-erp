import { and, gte, lt } from 'drizzle-orm';
import type { TenantDb } from '../db/client.js';
import { usage } from '../db/schema.js';
import { assinaturaAtiva } from './assinaturas.js';
import { listarCotas } from './cotas.js';

export interface ItemRelatorio {
  projectId: string;
  capability: string;
  requisicoes: number;
  tokens: number;
  custoInternoCentavos: number | null;
  cobrancaAlocadaCentavos: number | null;
  limiteRequisicoes: number | null;
  limiteTokens: number | null;
}

export interface RelatorioConsumo {
  periodo: { de: string; ate: string };
  plano: string | null;
  totals: {
    requisicoes: number;
    tokens: number;
    custoInternoCentavos: number | null;
    cobrancaAlocadaCentavos: number | null;
  };
  itens: ItemRelatorio[];
}

/**
 * Agregação somente sobre o que o Core devolveu. Custo ausente permanece null:
 * a AIDIA nunca preenche, estima ou recalcula valor financeiro.
 */
export async function relatorioConsumo(
  tx: TenantDb,
  tenantId: string,
  de: Date,
  ate: Date,
  agora = new Date(),
): Promise<RelatorioConsumo> {
  const assinatura = await assinaturaAtiva(tx, tenantId, agora);
  const cotas = assinatura ? await listarCotas(tx, tenantId, assinatura.id) : [];
  const registros = await tx.select().from(usage).where(and(
    gte(usage.createdAt, de),
    lt(usage.createdAt, ate),
  ));

  const mapa = new Map<string, ItemRelatorio>();
  let custoInterno: number | null = null;
  let cobrancaAlocada: number | null = null;

  for (const registro of registros) {
    const chave = `${registro.projectId}|${registro.capability}`;
    const cota = cotas.find((item) => item.projectId === registro.projectId);
    const item = mapa.get(chave) ?? {
      projectId: registro.projectId,
      capability: registro.capability,
      requisicoes: 0,
      tokens: 0,
      custoInternoCentavos: null,
      cobrancaAlocadaCentavos: null,
      limiteRequisicoes: cota?.requestLimit ?? null,
      limiteTokens: cota?.tokenLimit ?? null,
    };
    item.requisicoes += 1;
    item.tokens += registro.tokens;
    if (registro.costInternalCents !== null) {
      item.custoInternoCentavos = (item.custoInternoCentavos ?? 0) + registro.costInternalCents;
      custoInterno = (custoInterno ?? 0) + registro.costInternalCents;
    }
    if (registro.chargeAllocatedCents !== null) {
      item.cobrancaAlocadaCentavos =
        (item.cobrancaAlocadaCentavos ?? 0) + registro.chargeAllocatedCents;
      cobrancaAlocada = (cobrancaAlocada ?? 0) + registro.chargeAllocatedCents;
    }
    mapa.set(chave, item);
  }

  return {
    periodo: { de: de.toISOString(), ate: ate.toISOString() },
    plano: assinatura?.plano.code ?? null,
    totals: {
      requisicoes: registros.length,
      tokens: registros.reduce((soma, registro) => soma + registro.tokens, 0),
      custoInternoCentavos: custoInterno,
      cobrancaAlocadaCentavos: cobrancaAlocada,
    },
    itens: [...mapa.values()],
  };
}
