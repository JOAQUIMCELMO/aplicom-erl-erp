#!/usr/bin/env node
/** Confere SHA-256 e linhas das 14 cópias do kernel HTTP (`src/server/http.ts`). */
import { existsSync } from 'node:fs';

const modulo = new URL('../dist/extensoes/repositorio.js', import.meta.url);
if (!existsSync(modulo)) {
  console.error('[kernel-http] dist ausente: rode `npm run build --prefix aplicom`.');
  process.exit(2);
}

const { verificarKernelHttp } = await import(modulo.href);
const raiz = process.argv[2];
const relatorio = verificarKernelHttp(raiz ? { raiz } : {});

console.log(`[kernel-http] hash esperado: ${relatorio.hashEsperado}`);
for (const repo of relatorio.repositorios) {
  console.log(`[kernel-http] ${repo}: ${relatorio.hashs[repo]} (${relatorio.linhas[repo]} linhas)`);
}
for (const item of relatorio.divergencias) console.error(`[kernel-http] divergência: ${item}`);
console.log(relatorio.conforme ? '[kernel-http] CONFORME.' : '[kernel-http] DIVERGENTE.');
process.exitCode = relatorio.conforme ? 0 : 1;
