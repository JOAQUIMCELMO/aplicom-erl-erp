/**
 * Auditoria renderizada do Vision em 8 larguras. Mede overflow horizontal,
 * alvo de toque, foco visível e erros de console. Não conhece dado de app.
 *
 * Uso local (Chrome instalado):
 *   node bin/auditar.js --canal chrome --baseline
 * Uso na CI (Chromium do Playwright):
 *   npx playwright install --with-deps chromium
 *   node bin/auditar.js
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const LARGURAS_PADRAO = '320,360,414,768,1024,1280,1440,1920';

function opcao(nome, padrao) {
  const indice = process.argv.indexOf(nome);
  return indice >= 0 && process.argv[indice + 1] ? process.argv[indice + 1] : padrao;
}

const larguras = opcao('--larguras', LARGURAS_PADRAO)
  .split(',')
  .map((valor) => Number.parseInt(valor.trim(), 10))
  .filter((valor) => Number.isFinite(valor) && valor > 0);
const urlInformada = opcao('--url', '');
const url = urlInformada
  ? (urlInformada.includes('://') ? urlInformada : pathToFileURL(urlInformada).href)
  : pathToFileURL(`${RAIZ}lab/index.html`).href;
const origem = urlInformada || 'lab/index.html';
const canal = opcao('--canal', '');
const gravarBaseline = process.argv.includes('--baseline');
const dirBaseline = `${RAIZ}lab/baseline`;
const largurasBaseline = new Set([360, 768, 1280]);

if (larguras.length === 0) {
  console.error('[vision] nenhuma largura válida');
  process.exit(2);
}

const navegador = await chromium.launch(canal ? { channel: canal } : {});
const resultados = [];

for (const largura of larguras) {
  const toque = largura <= 768;
  const contexto = await navegador.newContext({
    viewport: { width: largura, height: 900 },
    hasTouch: toque,
    locale: 'pt-BR',
  });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on('console', (mensagem) => {
    if (mensagem.type() === 'error') erros.push(mensagem.text());
  });
  pagina.on('pageerror', (erro) => erros.push(String(erro)));

  await pagina.goto(url, { waitUntil: 'load' });
  await pagina.evaluate(async () => {
    await document.fonts.ready;
  });

  const medicao = await pagina.evaluate(() => {
    const raiz = document.documentElement;
    const overflow = Math.max(0, raiz.scrollWidth - raiz.clientWidth);
    const alvos = [...document.querySelectorAll('button, [role="menuitem"], input, select, textarea')]
      .filter((elemento) => {
        const estilo = getComputedStyle(elemento);
        const caixa = elemento.getBoundingClientRect();
        return estilo.display !== 'none' && estilo.visibility !== 'hidden'
          && caixa.width > 0 && caixa.height > 0;
      })
      .map((elemento) => {
        const caixa = elemento.getBoundingClientRect();
        return {
          tag: elemento.tagName.toLowerCase(),
          largura: Math.round(caixa.width),
          altura: Math.round(caixa.height),
        };
      });
    return { overflow, alvos };
  });

  await pagina.keyboard.press('Tab');
  let foco = { ok: false, motivo: 'nenhum controle recebeu foco' };
  for (let tentativa = 0; tentativa < 8; tentativa += 1) {
    foco = await pagina.evaluate(() => {
      const elemento = document.activeElement;
      if (!elemento || elemento === document.body) {
        return { ok: false, motivo: 'nenhum elemento recebeu foco' };
      }
      const interativo = elemento.matches('a, button, input, select, textarea, [role="menuitem"]');
      if (!interativo) return { ok: false, motivo: 'controle ainda não focado' };
      const estilo = getComputedStyle(elemento);
      return {
        ok: estilo.outlineStyle !== 'none' && Number.parseFloat(estilo.outlineWidth) > 0,
        tag: elemento.tagName.toLowerCase(),
        outline: `${estilo.outlineWidth} ${estilo.outlineStyle} ${estilo.outlineColor}`,
      };
    });
    if (foco.ok) break;
    await pagina.keyboard.press('Tab');
  }

  const pequenos = toque
    ? medicao.alvos.filter((alvo) => alvo.largura < 44 || alvo.altura < 44)
    : [];
  const problemas = [];
  if (medicao.overflow > 1) problemas.push(`overflow horizontal de ${medicao.overflow}px`);
  if (pequenos.length > 0) problemas.push(`${pequenos.length} alvo(s) abaixo de 44px`);
  if (!foco.ok) problemas.push(`foco sem contorno: ${foco.motivo ?? foco.outline}`);
  if (erros.length > 0) problemas.push(`${erros.length} erro(s) de console`);

  if (gravarBaseline && largurasBaseline.has(largura)) {
    mkdirSync(dirBaseline, { recursive: true });
    await pagina.screenshot({
      path: `${dirBaseline}/lab-${largura}.jpg`,
      fullPage: true,
      type: 'jpeg',
      quality: 60,
    });
  }

  resultados.push({
    largura,
    toque,
    overflow: medicao.overflow,
    alvos: medicao.alvos.length,
    pequenos,
    foco,
    erros,
    problemas,
  });
  console.log(`[vision] ${largura}px · ${medicao.alvos.length} alvo(s) · ${problemas.length === 0 ? 'ok' : problemas.join('; ')}`);
  await contexto.close();
}

await navegador.close();

const conforme = resultados.every((resultado) => resultado.problemas.length === 0);
const relatorio = { origem, larguras: resultados, conforme };
mkdirSync(`${RAIZ}lab`, { recursive: true });
writeFileSync(`${RAIZ}lab/auditoria.json`, `${JSON.stringify(relatorio, null, 2)}\n`, 'utf8');
console.log(`[vision] auditoria ${conforme ? 'APROVADA' : 'REPROVADA'} em ${larguras.length} larguras`);
process.exit(conforme ? 0 : 1);
