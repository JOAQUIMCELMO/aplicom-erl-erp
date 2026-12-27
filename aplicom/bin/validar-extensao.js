#!/usr/bin/env node
/** Validador único de extensão APLICOM. Requer `npm run build --prefix aplicom`. */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const raizDist = new URL('../dist/extensoes/index.js', import.meta.url);
if (!existsSync(raizDist)) {
  console.error('[extensao] dist ausente: rode `npm run build --prefix aplicom`.');
  process.exit(2);
}

const { validarExtensao } = await import(raizDist.href);
const raiz = process.argv[2] ? resolve(process.argv[2]) : undefined;
const relatorio = validarExtensao(raiz ? { raiz } : {});

console.log(`[extensao] ${relatorio.codigo} v${relatorio.versao}`);
console.log(`[extensao] raiz: ${relatorio.raiz}`);
for (const item of relatorio.verificacoes) console.log(`[extensao] ok: ${item}`);
for (const item of relatorio.naoVerificaveis) console.log(`[extensao] não verificável: ${item}`);
for (const item of relatorio.violacoes) console.error(`[extensao] violação: ${item}`);
console.log(
  relatorio.conforme
    ? '[extensao] CONFORME.'
    : `[extensao] FORA DO PADRÃO (${relatorio.violacoes.length} violação(ões)).`,
);
process.exitCode = relatorio.conforme ? 0 : 1;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  // Execução direta: o código acima já rodou no carregamento.
}
