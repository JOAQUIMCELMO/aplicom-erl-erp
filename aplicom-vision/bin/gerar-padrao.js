#!/usr/bin/env node
/**
 * Gera o contrato publicado (padrao/padrao.json) a partir da fonte canônica
 * compilada (PADRAO_APLICOM_V1). Determinístico; não editar o JSON à mão.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PADRAO_APLICOM_V1, breakpoints, densities, shellRegions } from '../dist/index.js';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const destino = join(raiz, 'padrao', 'padrao.json');

function regra(id) {
  const encontrada = PADRAO_APLICOM_V1.regras.find((item) => item.id === id);
  if (!encontrada) throw new Error(`[vision] regra ausente no padrão: ${id}`);
  return encontrada;
}

const contrato = {
  padrao: PADRAO_APLICOM_V1.codigo,
  versao: PADRAO_APLICOM_V1.versao,
  familiaFonte: PADRAO_APLICOM_V1.tokens.typography.family,
  tamanhosFonte: [
    PADRAO_APLICOM_V1.tokens.typography.sizeSm,
    PADRAO_APLICOM_V1.tokens.typography.sizeMd,
    PADRAO_APLICOM_V1.tokens.typography.sizeLg,
    PADRAO_APLICOM_V1.tokens.typography.sizeXl,
  ],
  pesosFonte: [
    PADRAO_APLICOM_V1.tokens.typography.weightRegular,
    PADRAO_APLICOM_V1.tokens.typography.weightMedium,
    PADRAO_APLICOM_V1.tokens.typography.weightBold,
  ],
  espacamentos: Object.values(PADRAO_APLICOM_V1.tokens.spacing),
  raios: Object.values(PADRAO_APLICOM_V1.tokens.radius),
  estadosBotao: regra('CX-COMP-002').parametros.exigidos,
  regioesShell: Object.values(shellRegions).filter((r) => r !== shellRegions.root && r !== shellRegions.aside),
  breakpoints: Object.values(breakpoints),
  densidades: Object.values(densities),
  contrasteTexto: 7,
  contrasteTextoGrande: 4.5,
  focoVisivel: true,
  movimentoReduzido: true,
};

mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, JSON.stringify(contrato, null, 2) + '\n', 'utf8');
console.log('[vision] padrao/padrao.json gerado a partir de PADRAO_APLICOM_V1');
