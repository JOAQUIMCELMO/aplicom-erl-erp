#!/usr/bin/env node
import { validarCatalogo } from '../src/validar.js';

const resultado = validarCatalogo();
const { grupos, campos, dominios, normalizacoes } = resultado.resumo;

if (resultado.ok) {
  console.log(
    `Catálogo fiscal válido: ${grupos} grupos, ${campos} campos, ${dominios} domínios, ${normalizacoes} normalizações.`
  );
  process.exit(0);
}

console.error(`Catálogo fiscal inválido: ${resultado.erros.length} problema(s).`);
for (const erro of resultado.erros) console.error(`- ${erro}`);
process.exit(1);
