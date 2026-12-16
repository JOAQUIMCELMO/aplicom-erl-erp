#!/usr/bin/env node
/**
 * Verificador de conformidade do APLICOM Vision.
 * Lê configuração pré-definida + declaração do aplicativo + evidência do código.
 *
 * Evidência aceita:
 * - cores literais no aplicativo e nos CSS do padrão que ele importa;
 * - foco visível e prefers-reduced-motion medidos no CSS publicado;
 * - classes literais e referências resolvidas a visual.*, layout.*,
 *   shellRegions.* e densities.*, inclusive dentro de interpolação.
 *
 * Não conhece domínio, tenant, permissão ou fornecedor.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  layout, medirAcessibilidadeCss, medirContrastesColorStudio,
  PADRAO_APLICOM_V1, shellRegions, validarUso, visual, densities,
} from '../dist/index.js';

const alvo = resolve(process.argv[2] ?? '.');
const pacote = fileURLToPath(new URL('..', import.meta.url));
const raizPacote = resolve(pacote);
const eOPacote = alvo === raizPacote;
const ignorados = new Set(['node_modules', 'dist', '.git']);

function listar(diretorio) {
  const encontrados = [];
  const visitar = (atual) => {
    for (const entrada of readdirSync(atual, { withFileTypes: true })) {
      if (ignorados.has(entrada.name)) continue;
      const completo = join(atual, entrada.name);
      if (entrada.isDirectory()) visitar(completo);
      else encontrados.push(completo);
    }
  };
  visitar(diretorio);
  return encontrados;
}

function lerJson(caminho) {
  if (!existsSync(caminho)) return {};
  try {
    return JSON.parse(readFileSync(caminho, 'utf8'));
  } catch {
    console.error(`[vision] declaração inválida: ${caminho}`);
    process.exit(1);
  }
}
function lerJsonObrigatorio(caminho, rotulo) {
  if (!existsSync(caminho)) {
    console.error(`[vision] ${rotulo} ausente: ${caminho}`);
    process.exit(1);
  }
  try {
    return JSON.parse(readFileSync(caminho, 'utf8'));
  } catch {
    console.error(`[vision] ${rotulo} inválido: ${caminho}`);
    process.exit(1);
  }
}


// Contrato padrão publicado pelo Vision (fonte única). O app pode declarar
// apenas evidência/override explícito (ex.: coresPersonalizadas); os campos do
// contrato vêm do Vision e não podem ser sobrescritos por app.
const contratoPadrao = lerJsonObrigatorio(
  join(raizPacote, 'padrao', 'padrao.json'),
  'contrato do padrão (padrao/padrao.json)',
);
const declaradoApp = lerJson(join(alvo, 'aplicom-vision.config.json'));
const padraoEscolhido = declaradoApp.padrao ?? contratoPadrao.padrao;
if (padraoEscolhido !== PADRAO_APLICOM_V1.codigo) {
  console.error(`[vision] padrão desconhecido: ${padraoEscolhido}`);
  process.exit(1);
}
const declarado = {
  ...contratoPadrao,
  padrao: PADRAO_APLICOM_V1.codigo,
  ...(declaradoApp.coresPersonalizadas !== undefined
    ? { coresPersonalizadas: declaradoApp.coresPersonalizadas }
    : {}),
};

const diretorioFonte = join(alvo, 'src');
const arquivosAplicativo = [
  ...(existsSync(diretorioFonte) ? listar(diretorioFonte) : []),
  ...(existsSync(join(alvo, 'index.html')) ? [join(alvo, 'index.html')] : []),
].filter((caminho) => /\.(ts|tsx|js|jsx|html|css)$/.test(caminho));

// CSS publicado pelo próprio pacote. O aplicativo só pode consumir estes arquivos.
const cssDoPacote = {
  '@aplicom/vision/design/theme.css': join(raizPacote, 'design/theme.css'),
  '@aplicom/vision/design/color-studio.css': join(raizPacote, 'design/color-studio.css'),
  '@aplicom/vision/layout/shell.css': join(raizPacote, 'layout/shell.css'),
};
const arquivosCssConfiaveis = new Set(
  eOPacote
    ? Object.values(cssDoPacote).filter((caminho) => existsSync(caminho))
    : [],
);
const textosAplicativo = new Map();

for (const arquivo of arquivosAplicativo) {
  const texto = readFileSync(arquivo, 'utf8');
  textosAplicativo.set(arquivo, texto);
  for (const achado of texto.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g)) {
    const especificador = achado[1];
    if (!especificador.endsWith('.css')) continue;
    const mapeado = cssDoPacote[especificador];
    if (mapeado && existsSync(mapeado)) {
      arquivosCssConfiaveis.add(mapeado);
      continue;
    }
    const resolvido = resolve(dirname(arquivo), especificador);
    if (resolvido.startsWith(raizPacote) && existsSync(resolvido)) {
      arquivosCssConfiaveis.add(resolvido);
    }
  }
}

const tabelas = { visual, layout, shellRegions, densities };
const classesDoPacote = [
  ...Object.values(visual),
  layout.container,
  layout.columns,
  layout.column,
  layout.sections,
  ...Object.values(shellRegions),
  ...Object.values(densities),
];

function resolverReferencia(expressao) {
  const normalizada = expressao
    .replace(/\s+/g, '')
    .replace(/\[\s*(['"])([^'"]+)\1\s*\]/g, '.$2');
  let atual = tabelas;
  for (const parte of normalizada.split('.').filter(Boolean)) {
    if (atual === null || typeof atual !== 'object'
      || !Object.prototype.hasOwnProperty.call(atual, parte)) {
      return undefined;
    }
    atual = atual[parte];
  }
  return typeof atual === 'string' ? atual : undefined;
}

const cores = [];
const classes = [];
let estilosInline = false;
const cor = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*[\d.]+)?\s*\)/g;
const referenciaPublicada = /\b(visual|layout|shellRegions|densities)(?:\s*\.\s*[A-Za-z_$][\w$]*|\s*\[\s*['"][^'"]+['"]\s*\])+/g;

for (const arquivo of [...arquivosAplicativo, ...arquivosCssConfiaveis]) {
  const texto = readFileSync(arquivo, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const achado of texto.matchAll(cor)) cores.push(achado[0]);
}

for (const [arquivo, textoOriginal] of textosAplicativo) {
  // Caminhos de import não são referências a classes publicadas.
  const texto = textoOriginal
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(?:from\s*|import\s*)['"][^'"]+['"]/g, ' ');
  for (const achado of texto.matchAll(/class(?:Name)?\s*=\s*(["'`])([^"'`]*?)\1/g)) {
    const literais = achado[2].replace(/\$\{[^}]*\}/g, ' ');
    classes.push(...literais.split(/\s+/).filter(Boolean));
  }
  for (const achado of texto.matchAll(referenciaPublicada)) {
    const expressao = achado[0];
    const valor = resolverReferencia(expressao);
    // Referência a uma classe não publicada também é violação: não some.
    classes.push(valor ?? expressao.replace(/\s+/g, ''));
  }
  if (/style\s*=/.test(texto)) estilosInline = true;
}

if (eOPacote) classes.push(...classesDoPacote);

// Acessibilidade estrutural é evidência do CSS publicado, não da declaração
// do aplicativo: uma config.json não pode ativar o que o CSS não entrega.
const evidenciaAcessibilidade = medirAcessibilidadeCss(
  [...arquivosCssConfiaveis].map((caminho) => readFileSync(caminho, 'utf8')),
);

// regras.ts declara padrões proibidos como dados (catálogo de regras);
// a varredura de código ignora esse arquivo para não confundir metadado com implementação.
const codigoPacote = listar(join(pacote, 'src'))
  .filter((caminho) => caminho.endsWith('.ts') && !caminho.endsWith('regras.ts'))
  .map((caminho) => readFileSync(caminho, 'utf8'))
  .join('\n');
const usaApiOuTenant = /fetch\(|tenantId|Authorization|client_secret|\/api\/v1/.test(codigoPacote);

const relatorio = validarUso({
  cores,
  coresPersonalizadas: declarado.coresPersonalizadas,
  classes,
  estilosInline,
  // O APLICOM Vision publica CSS; um aplicativo não pode criar CSS próprio.
  cssLocal: !eOPacote && arquivosAplicativo.some((caminho) => caminho.endsWith('.css')),
  usaApiOuTenant,
  contrasteTexto: declarado.contrasteTexto,
  contrasteTextoGrande: declarado.contrasteTextoGrande,
  familiaFonte: declarado.familiaFonte,
  tamanhosFonte: declarado.tamanhosFonte,
  pesosFonte: declarado.pesosFonte,
  espacamentos: declarado.espacamentos,
  raios: declarado.raios,
  estadosBotao: declarado.estadosBotao,
  regioesShell: declarado.regioesShell,
  breakpoints: declarado.breakpoints,
  densidades: declarado.densidades,
  focoVisivel: evidenciaAcessibilidade.focoVisivel,
  movimentoReduzido: evidenciaAcessibilidade.movimentoReduzido,
}, PADRAO_APLICOM_V1);

// O catálogo é medido, não apenas declarado: nenhum par renderizado abaixo do mínimo.
if (eOPacote) {
  const contrastes = medirContrastesColorStudio();
  for (const item of contrastes.pares.filter((par) => par.razao < par.minimo)) {
    relatorio.violacoes.push({
      regraId: 'CX-COR-002',
      titulo: 'Contraste renderizado do COLOR STUDIO',
      severidade: 'obrigatoria',
      mensagem: `${item.ambienteId}/${item.modo} ${item.par}: `
        + `${item.razao.toFixed(2)}:1 abaixo de ${item.minimo}:1`,
    });
  }
  relatorio.conforme = !relatorio.violacoes.some((v) => v.severidade === 'obrigatoria');
}

console.log(`[vision] padrão ${relatorio.padrao} v${relatorio.versao}`);
console.log(
  `[vision] evidência: ${cores.length} cor(es) · ${classes.length} classe(s) · `
  + `${arquivosCssConfiaveis.size} CSS do padrão`,
);
console.log(
  `[vision] ${relatorio.totalRegras} regras · `
  + `${relatorio.violacoes.length} violação(ões) · `
  + `${relatorio.naoVerificaveis.length} não verificável(is)`,
);
for (const violacao of relatorio.violacoes) {
  console.log(`  [${violacao.severidade}] ${violacao.regraId} — ${violacao.titulo}: ${violacao.mensagem}`);
}
console.log(relatorio.conforme
  ? '[vision] DENTRO DO PADRÃO.'
  : '[vision] FORA DO PADRÃO.');

process.exitCode = relatorio.conforme ? 0 : 1;
