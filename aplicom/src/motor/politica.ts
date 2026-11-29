import type { ErrorCode } from '../contratos/errors/codes.js';

/**
 * UM-007 (D7): as duas camadas da política são avaliadas de forma independente.
 * A decisão final é `camada 1 AND camada 2`. Em divergência, nega e registra.
 */
export interface Decisao {
  aprovado: boolean;
  motivos: string[];
  code?: ErrorCode;
  /** Sinal para o adaptador gravar a divergência; não autoriza a operação. */
  divergencia?: boolean;
}

export interface ContextoPolitica {
  tenantId: string;
  appId: string;
  appUuid: string;
  userId?: string;
  capabilityCode: string;
  parameters: Record<string, unknown>;
  capabilityId: string;
  connectorVersionId: string;
}

export function aprovar(): Decisao {
  return { aprovado: true, motivos: [] };
}

export function negar(code: ErrorCode, motivo: string): Decisao {
  return { aprovado: false, motivos: [motivo], code };
}

/** Composição canônica usada pelo Core; nenhuma camada pode ignorar a outra. */
export function comporDecisao(regras: Decisao, tabelas: Decisao): Decisao {
  if (regras.aprovado && tabelas.aprovado) return aprovar();

  const motivos = [...regras.motivos, ...tabelas.motivos];

  if (regras.aprovado !== tabelas.aprovado) {
    return {
      aprovado: false,
      motivos,
      code: 'PDP_DISAGREEMENT',
      divergencia: true,
    };
  }

  return { aprovado: false, motivos, code: regras.code ?? tabelas.code };
}
