#!/usr/bin/env node
/** Gera o CSS publicado do COLOR STUDIO a partir do catálogo compilado. */
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cssAmbientes } from '../dist/index.js';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const destino = join(raiz, 'design', 'color-studio.css');
writeFileSync(destino, cssAmbientes(), 'utf8');
console.log('[color-studio] CSS gerado: design/color-studio.css');
