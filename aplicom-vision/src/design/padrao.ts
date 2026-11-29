import { layout } from '../layout/grid.js';
import { designTokens } from './tokens.js';
import { REGRAS, type Regra } from './regras.js';
import { visual } from './visual.js';

/** Configuração pré-definida e versionada. O aplicativo escolhe um código. */
export interface Padrao {
  codigo: string;
  nome: string;
  versao: string;
  tokens: typeof designTokens;
  classes: {
    visual: typeof visual;
    layout: typeof layout;
  };
  regras: readonly Regra[];
}

export const PADRAO_APLICOM_V1: Padrao = {
  codigo: 'APLICOM_V1',
  nome: 'Padrão visual APLICOM — versão 1',
  versao: '1.0.0',
  tokens: designTokens,
  classes: { visual, layout },
  regras: REGRAS,
};

export const PADROES: readonly Padrao[] = [PADRAO_APLICOM_V1];

export function obterPadrao(codigo: string): Padrao | undefined {
  return PADROES.find((padrao) => padrao.codigo === codigo);
}
