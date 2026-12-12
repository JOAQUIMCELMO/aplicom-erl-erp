#!/usr/bin/env node
/**
 * Sincroniza apenas o bloco `:root` de design/theme.css com designTokens.
 * O restante do arquivo (componentes escritos à mão) não é tocado.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cssTokensRaiz } from '../dist/design/css.js';

const tema = fileURLToPath(new URL('../design/theme.css', import.meta.url));
const atual = readFileSync(tema, 'utf8');
const marcador = /^:root \{[\s\S]*?\n\}/m;

if (!marcador.test(atual)) {
  console.error('[vision] theme.css sem bloco :root reconhecível.');
  process.exit(1);
}

const novo = atual.replace(marcador, cssTokensRaiz());
if (novo !== atual) writeFileSync(tema, novo, 'utf8');
console.log('[vision] theme.css: bloco :root sincronizado com designTokens');
