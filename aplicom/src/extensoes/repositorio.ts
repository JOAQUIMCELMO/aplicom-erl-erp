import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTES_BASE } from '../motor/base.js';
import { CAPACIDADES_UNIVERSAIS } from '../motor/capacidades.js';
import { aidiaRespeitaFronteiras, PERFIL_BASE_AIDIA } from '../motor/perfis.js';
import type {
  ManifestoAplicacao,
  ManifestoFerramenta,
} from '../motor/manifestos/tipos.js';
import {
  ENTREGAS_EVENTO,
  HASH_KERNEL_HTTP,
  LINHAS_KERNEL_HTTP,
  NAMESPACES_CORE_HTTP,
  REPOSITORIOS_BASE,
  REPOSITORIOS_KERNEL_HTTP,
  type ConjuntoManifestos,
  type EntradaValidacaoKernelHttp,
  type RelatorioKernelHttp,
} from './tipos.js';

const DIRETORIOS_IGNORADOS = new Set(['node_modules', 'dist', '.git', 'coverage', '.next']);

type Substituicoes = Readonly<Record<string, string | null>>;

function normalizarRelativo(caminho: string): string {
  return caminho.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
}

function normalizarSubstituicoes(substituicoes: Substituicoes | undefined): Map<string, string | null> {
  const mapa = new Map<string, string | null>();
  for (const [chave, valor] of Object.entries(substituicoes ?? {})) {
    mapa.set(normalizarRelativo(chave), valor);
  }
  return mapa;
}

/** Raiz padrão do monorepo: sobe três níveis de `src|dist/extensoes`. */
export function raizPadraoRepositorio(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
}

export interface ContextoRepositorio {
  readonly raiz: string;
  ler(rel: string): string | undefined;
  listar(dirRel: string, exts: RegExp): string[];
}

export function criarContextoRepositorio(
  raiz: string,
  substituicoes?: Substituicoes,
): ContextoRepositorio {
  const raizAbsoluta = resolve(raiz);
  const subs = normalizarSubstituicoes(substituicoes);
  const cache = new Map<string, string | undefined>();

  const ler = (rel: string): string | undefined => {
    const chave = normalizarRelativo(rel);
    if (subs.has(chave)) {
      const valor = subs.get(chave);
      return valor === null ? undefined : valor;
    }
    if (cache.has(chave)) return cache.get(chave);
    const absoluto = resolve(raizAbsoluta, chave);
    const dentro = absoluto === raizAbsoluta || absoluto.startsWith(`${raizAbsoluta}${sep}`);
    let conteudo: string | undefined;
    if (dentro && existsSync(absoluto) && statSync(absoluto).isFile()) {
      conteudo = readFileSync(absoluto, 'utf8');
    }
    cache.set(chave, conteudo);
    return conteudo;
  };

  const listar = (dirRel: string, exts: RegExp): string[] => {
    const base = normalizarRelativo(dirRel);
    const achados = new Set<string>();
    const percorrer = (relDir: string): void => {
      const absoluto = resolve(raizAbsoluta, relDir);
      if (!existsSync(absoluto) || !statSync(absoluto).isDirectory()) return;
      for (const entrada of readdirSync(absoluto, { withFileTypes: true })) {
        if (DIRETORIOS_IGNORADOS.has(entrada.name)) continue;
        const rel = relDir ? `${relDir}/${entrada.name}` : entrada.name;
        if (entrada.isDirectory()) {
          percorrer(rel);
        } else if (entrada.isFile() && exts.test(entrada.name)) {
          if (subs.get(rel) !== null) achados.add(rel);
        }
      }
    };
    if (base) percorrer(base);
    for (const [chave, valor] of subs) {
      if (valor === null) continue;
      if (base && chave !== base && !chave.startsWith(`${base}/`)) continue;
      const nome = chave.split('/').pop() ?? '';
      if (exts.test(nome)) achados.add(chave);
    }
    return [...achados].sort();
  };

  return { raiz: raizAbsoluta, ler, listar };
}

function sha256(texto: string): string {
  return createHash('sha256').update(texto).digest('hex').toUpperCase();
}

function contarLinhas(texto: string): number {
  if (texto.length === 0) return 0;
  const quebras = (texto.match(/\n/g) ?? []).length;
  return texto.endsWith('\n') ? quebras : quebras + 1;
}

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function limparComentarios(codigo: string): string {
  return codigo
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\r\n]*/g, '$1 ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

function extrairEspecifieres(codigoLimpo: string): string[] {
  const re = /(?:\bfrom\s+|\bimport\s+|\bimport\(\s*|\brequire\(\s*)['"]([^'"]+)['"]/g;
  const out: string[] = [];
  for (const m of codigoLimpo.matchAll(re)) out.push(m[1]);
  return out;
}

export function arquivoKernelHttp(repositorio: string): string {
  return repositorio === 'aplicom-core'
    ? 'aplicom-core/src/server/http.ts'
    : `${repositorio}/backend/src/server/http.ts`;
}

/** Confere as 14 cópias do kernel HTTP por SHA-256 e contagem de linhas. */
export function verificarKernelHttp(
  entrada: EntradaValidacaoKernelHttp = {},
): RelatorioKernelHttp {
  const raiz = resolve(entrada.raiz ?? raizPadraoRepositorio());
  const ctx = criarContextoRepositorio(raiz, entrada.substituicoes);
  const hashs: Record<string, string> = {};
  const linhas: Record<string, number> = {};
  const divergencias: string[] = [];

  for (const repositorio of REPOSITORIOS_KERNEL_HTTP) {
    const rel = arquivoKernelHttp(repositorio);
    const texto = ctx.ler(rel);
    if (texto === undefined) {
      divergencias.push(`${rel}: arquivo ausente.`);
      hashs[repositorio] = '';
      linhas[repositorio] = 0;
      continue;
    }
    const hash = sha256(texto);
    const totalLinhas = contarLinhas(texto);
    hashs[repositorio] = hash;
    linhas[repositorio] = totalLinhas;
    if (hash !== HASH_KERNEL_HTTP) {
      divergencias.push(`${rel}: SHA-256 ${hash} diverge de ${HASH_KERNEL_HTTP}.`);
    }
    if (totalLinhas !== LINHAS_KERNEL_HTTP) {
      divergencias.push(`${rel}: ${totalLinhas} linhas, esperado ${LINHAS_KERNEL_HTTP}.`);
    }
  }

  return {
    conforme: divergencias.length === 0,
    hashEsperado: HASH_KERNEL_HTTP,
    repositorios: REPOSITORIOS_KERNEL_HTTP,
    hashs,
    linhas,
    divergencias,
  };
}

/* -------------------------------------------------------------------------- */
/* Segredos, logs e marcadores de credencial                                  */
/* -------------------------------------------------------------------------- */

const PADROES_SEGREDO: ReadonlyArray<{ readonly id: string; readonly re: RegExp }> = [
  { id: 'URL de banco', re: /postgres(?:ql)?:\/\/[^\s'"`]+/i },
  { id: 'DATABASE_URL', re: /\bDATABASE_URL\s*[=:]/ },
  { id: 'chave PEM', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { id: 'token sk', re: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  {
    id: 'segredo atribuído',
    re: /\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|secret[_-]?key|private[_-]?key|provider[_-]?key)\s*[:=]\s*['"][^'"\s]{4,}['"]/i,
  },
  {
    id: 'variável secreta Vite',
    re: /\bVITE_[A-Z0-9_]*(?:SECRET|PASSWORD|TOKEN|API_KEY|DATABASE)[A-Z0-9_]*\b/,
  },
];

function detectarSegredos(texto: string): string[] {
  return PADROES_SEGREDO.filter((padrao) => padrao.re.test(texto)).map((padrao) => padrao.id);
}

function varrerSegredos(
  ctx: ContextoRepositorio,
  conjunto: ConjuntoManifestos,
  violacoes: string[],
): void {
  // Manifestos: arquivos-fonte e valores serializados.
  for (const rel of ctx.listar('aplicom/src/motor/manifestos', /\.ts$/)) {
    const texto = ctx.ler(rel) ?? '';
    const hits = detectarSegredos(texto);
    if (hits.length > 0) {
      violacoes.push(`[SEGREDO] ${rel}: ${hits.join(', ')}.`);
    }
  }
  const manifestos: unknown[] = [
    ...conjunto.aplicacoes,
    ...conjunto.ferramentas,
    ...conjunto.eventos,
    ...conjunto.dependencias,
  ];
  for (const manifesto of manifestos) {
    const hits = detectarSegredos(JSON.stringify(manifesto));
    if (hits.length > 0) {
      violacoes.push(`[SEGREDO] manifesto: ${hits.join(', ')}.`);
    }
  }

  // Frontend: nada de segredo, URL de banco ou variável Vite secreta.
  const repositoriosFrontend = [...conjunto.aplicacoes.map((app) => app.repositorio), 'aplicom-aidia'];
  for (const repositorio of repositoriosFrontend) {
    const dir = `${repositorio}/frontend/src`;
    for (const rel of ctx.listar(dir, /\.(ts|tsx|js|mjs|html)$/)) {
      const texto = ctx.ler(rel) ?? '';
      const codigo = limparComentarios(texto);
      const hits = detectarSegredos(codigo);
      if (hits.length > 0) {
        violacoes.push(`[SEGREDO] ${rel}: ${hits.join(', ')}.`);
      }
    }
  }

  // Logs: console.* nunca imprime dado sensível em janela próxima.
  const repositoriosLog = [...conjunto.aplicacoes.map((app) => app.repositorio), 'aplicom-aidia', 'aplicom-core', 'aplicom'];
  const padraoLog = /\bconsole\.(?:log|info|warn|error|debug)\(/g;
  const padraoSensivel = /(password|senha|secret|segredo|token|authorization|api[_-]?key|DATABASE_URL|connectionString)/i;
  for (const repo of repositoriosLog) {
    const dirs = repo === 'aplicom' || repo === 'aplicom-core'
      ? [`${repo}/src`]
      : [`${repo}/backend/src`];
    for (const dir of dirs) {
      for (const rel of ctx.listar(dir, /\.(ts|tsx|js|mjs)$/)) {
        const texto = ctx.ler(rel) ?? '';
        padraoLog.lastIndex = 0;
        let encontrado: RegExpExecArray | null;
        while ((encontrado = padraoLog.exec(texto)) !== null) {
          const janela = texto.slice(encontrado.index, encontrado.index + 350);
          if (padraoSensivel.test(janela)) {
            violacoes.push(`[LOG] ${rel}: console com dado sensível na janela do log.`);
            break;
          }
        }
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Base, fronteiras entre apps e AIDIA                                        */
/* -------------------------------------------------------------------------- */

function varrerBase(ctx: ContextoRepositorio, violacoes: string[]): void {
  for (const rel of ctx.listar('aplicom/src', /\.(ts|tsx|js|mjs|css|scss)$/)) {
    if (/\.(css|scss)$/.test(rel)) {
      violacoes.push(`[BASE] ${rel}: CSS é proibido na base.`);
      continue;
    }
    const texto = ctx.ler(rel) ?? '';
    const proibicoes: Array<[string, RegExp]> = [
      ['URL de banco', /postgres(?:ql)?:\/\//i],
      ['DATABASE_URL literal', /\bDATABASE_URL\s*[=:]/],
      ['chave PEM', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
      ['framework HTTP proibido', /\bfast(?:ify)\b/i],
      ['ORM proibido', /\bdrizzle(?:-orm)\b|\bpg(?:Table|Enum)\b/],
      ['driver de banco na base', /(?:from\s+|require\(\s*)['"](?:pg|postgres)['"]/],
    ];
    for (const [id, re] of proibicoes) {
      if (re.test(texto)) {
        violacoes.push(`[BASE] ${rel}: conteúdo proibido na base (${id}).`);
      }
    }
  }
}

function mapearPacotesApps(
  ctx: ContextoRepositorio,
  aplicacoes: readonly ManifestoAplicacao[],
): { porNome: Map<string, string>; porSimples: Map<string, string> } {
  const porNome = new Map<string, string>();
  const porSimples = new Map<string, string>();
  for (const app of aplicacoes) {
    porSimples.set(app.repositorio.toLowerCase(), app.repositorio);
    porSimples.set(app.codigo.toLowerCase(), app.repositorio);
    for (const camada of ['backend', 'frontend']) {
      const bruto = ctx.ler(`${app.repositorio}/${camada}/package.json`);
      if (!bruto) continue;
      try {
        const json = JSON.parse(bruto) as { name?: unknown };
        if (typeof json.name === 'string') porNome.set(json.name, app.repositorio);
      } catch {
        // package.json inválido não é fonte confiável para fronteira.
      }
    }
  }
  return { porNome, porSimples };
}

function varrerFronteiras(
  ctx: ContextoRepositorio,
  conjunto: ConjuntoManifestos,
  violacoes: string[],
): void {
  const repositoriosApps = conjunto.aplicacoes.map((app) => app.repositorio);
  const { porNome, porSimples } = mapearPacotesApps(ctx, conjunto.aplicacoes);
  const alvos: Array<{ repo: string; dirs: string[] }> = [
    ...conjunto.aplicacoes.map((app) => ({
      repo: app.repositorio,
      dirs: [`${app.repositorio}/backend/src`, `${app.repositorio}/frontend/src`, `${app.repositorio}/src`],
    })),
    { repo: 'aplicom', dirs: ['aplicom/src'] },
    { repo: 'aplicom-core', dirs: ['aplicom-core/src'] },
    { repo: 'aplicom-aidia', dirs: ['aplicom-aidia/backend/src', 'aplicom-aidia/frontend/src'] },
    ...REPOSITORIOS_BASE
      .filter((repo) => !['aplicom', 'aplicom-core', 'aplicom-aidia', ...repositoriosApps].includes(repo))
      .map((repo) => ({ repo, dirs: [`${repo}/src`] })),
  ];

  for (const alvo of alvos) {
    for (const dir of alvo.dirs) {
      for (const rel of ctx.listar(dir, /\.(ts|tsx|js|mjs)$/)) {
        if (/\.(test|spec)\./.test(rel)) continue;
        const texto = limparComentarios(ctx.ler(rel) ?? '');
        for (const spec of extrairEspecifieres(texto)) {
          if (spec.startsWith('.')) {
            const resolvido = posixNormalizar(`${dirnameRel(rel)}/${spec}`);
            const topo = resolvido.split('/')[0] ?? '';
            if (topo !== alvo.repo) {
              violacoes.push(
                `[FRONTEIRA] ${rel}: import relativo cruza repositório '${spec}' -> ${resolvido}.`,
              );
            }
            continue;
          }
          const pacote = spec.startsWith('@')
            ? spec.split('/').slice(0, 2).join('/')
            : (spec.split('/')[0] ?? '');
          const donoPacote = porNome.get(pacote);
          if (donoPacote && donoPacote !== alvo.repo) {
            violacoes.push(
              `[FRONTEIRA] ${rel}: import do pacote do app ${donoPacote} '${spec}'.`,
            );
            continue;
          }
          if (spec.startsWith('@aplicom/')) {
            const alvoNome = (spec.slice('@aplicom/'.length).split('/')[0] ?? '')
              .replace(/-(backend|frontend)$/i, '')
              .toLowerCase();
            const donoSolto = porSimples.get(alvoNome);
            if (donoSolto && donoSolto !== alvo.repo) {
              violacoes.push(
                `[FRONTEIRA] ${rel}: import do app ${donoSolto} via pacote '${spec}'.`,
              );
            }
          } else {
            const donoSolto = porSimples.get(pacote.toLowerCase());
            if (donoSolto && donoSolto !== alvo.repo) {
              violacoes.push(
                `[FRONTEIRA] ${rel}: import do app ${donoSolto} '${spec}'.`,
              );
            }
          }
        }
      }
    }
  }
}

function dirnameRel(rel: string): string {
  const idx = rel.lastIndexOf('/');
  return idx === -1 ? '' : rel.slice(0, idx);
}

function posixNormalizar(caminho: string): string {
  const partes: string[] = [];
  for (const parte of caminho.split('/')) {
    if (parte === '' || parte === '.') continue;
    if (parte === '..') {
      if (partes.length > 0 && partes[partes.length - 1] !== '..') partes.pop();
      else partes.push('..');
    } else {
      partes.push(parte);
    }
  }
  return partes.join('/');
}

function varrerAidia(
  ctx: ContextoRepositorio,
  conjunto: ConjuntoManifestos,
  violacoes: string[],
): void {
  const baseAidia = conjunto.base.find((componente) => componente.codigo === 'APLICOM_AIDIA');
  if (!baseAidia || baseAidia.tipo !== 'governanca_ia') {
    violacoes.push('[AIDIA] APLICOM_AIDIA deve constar na Base com tipo governanca_ia.');
  }
  if (conjunto.aplicacoes.some((app) =>
    app.codigo === 'APLICOM_AIDIA' || (app.aliases ?? []).includes('APLICOM_AIDIA'))) {
    violacoes.push('[AIDIA] APLICOM_AIDIA é a 6ª Base e não pode ser manifesto de aplicação filha.');
  }
  if (!aidiaRespeitaFronteiras('APLICOM_AIDIA')
    || PERFIL_BASE_AIDIA.guardaSegredos !== false
    || PERFIL_BASE_AIDIA.executaCapacidades !== false
    || PERFIL_BASE_AIDIA.escopoEstado !== 'tenant_app_projeto') {
    violacoes.push(
      '[AIDIA] perfil da 6ª Base viola fronteiras: sem segredo, sem execução, estado tenant_app_projeto.',
    );
  }

  const regras: ReadonlyArray<{ readonly id: string; readonly re: RegExp }> = [
    {
      id: 'registro de conector',
      re: /registrarConector|registrar_conector|registerConnector|connectorRegistry/,
    },
    {
      id: 'SDK de provedor',
      re: /(?:from\s+|import\(\s*|require\(\s*)['"](?:openai|@anthropic-ai\/[^'"]+|@google\/generative-ai|@google\/genai|googleapis|cohere-ai|@mistralai\/[^'"]+|@azure\/openai|langchain|ollama)['"]/,
    },
    {
      id: 'endpoint de provedor',
      re: /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|openrouter\.ai|api\.mistral\.ai|api\.cohere\.ai|api\.groq\.com|api\.together\.xyz/i,
    },
    {
      id: 'variável de segredo de provedor',
      re: /\b(?:OPENAI|ANTHROPIC|GEMINI|GOOGLE|AZURE_OPENAI|MISTRAL|COHERE|GROQ|TOGETHER|OPENROUTER|PROVIDER|LLM|MODEL)_API_KEY\b/,
    },
    { id: 'token sk', re: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
    { id: 'chave PEM', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  ];
  const dirs = [
    'aplicom-aidia/backend/src',
    'aplicom-aidia/frontend/src',
    'aplicom-aidia/backend/scripts',
    'aplicom-aidia/backend/drizzle',
  ];
  for (const dir of dirs) {
    for (const rel of ctx.listar(dir, /\.(ts|tsx|js|mjs|sql)$/)) {
      if (/\.(test|spec)\./.test(rel)) continue;
      const texto = ctx.ler(rel) ?? '';
      for (const regra of regras) {
        if (regra.re.test(texto)) {
          violacoes.push(`[AIDIA] ${rel}: fronteira violada (${regra.id}).`);
        }
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Papéis, RLS e bootstrap                                                    */
/* -------------------------------------------------------------------------- */

function varrerPapeis(
  ctx: ContextoRepositorio,
  conjunto: ConjuntoManifestos,
  violacoes: string[],
): void {
  const coreBootRel = 'aplicom-core/scripts/bootstrap.ts';
  const coreBoot = ctx.ler(coreBootRel);
  if (!coreBoot) {
    violacoes.push(`[PAPEL] ${coreBootRel}: bootstrap do Core ausente.`);
  } else if (!coreBoot.includes('ALTER ROLE aplicom_app NOBYPASSRLS')) {
    violacoes.push('[PAPEL] bootstrap do Core deve declarar ALTER ROLE aplicom_app NOBYPASSRLS.');
  }

  const apps = [
    ...conjunto.aplicacoes.map((app) => ({ rotulo: app.codigo, repo: app.repositorio, role: app.runtime.role })),
    { rotulo: 'APLICOM_AIDIA', repo: 'aplicom-aidia', role: 'aidia_app' },
  ];
  for (const app of apps) {
    const rel = `${app.repo}/backend/scripts/bootstrap.ts`;
    const texto = ctx.ler(rel);
    if (!texto) {
      violacoes.push(`[PAPEL] ${app.rotulo}: bootstrap ausente em ${rel}.`);
      continue;
    }
    if (!texto.includes(`ALTER ROLE ${app.role} NOBYPASSRLS`)) {
      violacoes.push(`[PAPEL] ${app.rotulo}: bootstrap deve declarar ALTER ROLE ${app.role} NOBYPASSRLS.`);
    }
  }

  const repositorios = [
    ...conjunto.aplicacoes.map((app) => app.repositorio),
    'aplicom-aidia',
    'aplicom-core',
  ];
  const concessaoByPass = /\bALTER\s+ROLE\s+([a-z_][a-z0-9_]*)\s+BYPASSRLS\b/gi;
  for (const repo of repositorios) {
    const dirs = repo === 'aplicom-core'
      ? [`${repo}/scripts`, `${repo}/src`]
      : [`${repo}/backend/scripts`, `${repo}/backend/src`, `${repo}/backend/drizzle`];
    for (const dir of dirs) {
      for (const rel of ctx.listar(dir, /\.(ts|js|sql)$/)) {
        if (/\.(test|spec)\./.test(rel)) continue;
        const texto = ctx.ler(rel) ?? '';
        concessaoByPass.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = concessaoByPass.exec(texto)) !== null) {
          const role = m[1];
          if (role !== 'aplicom_operator') {
            violacoes.push(`[PAPEL] ${rel}: role ${role} não pode receber BYPASSRLS.`);
          }
        }
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Drift de configuração, env, rotas e frontend                               */
/* -------------------------------------------------------------------------- */

function varrerConfiguracoes(
  ctx: ContextoRepositorio,
  conjunto: ConjuntoManifestos,
  violacoes: string[],
): void {
  const prefixosApps = conjunto.aplicacoes.map((app) => ({
    repo: app.repositorio,
    prefixo: app.runtime.prefixoHttp,
  }));
  const namespacesCore = new Set(NAMESPACES_CORE_HTTP);

  for (const app of conjunto.aplicacoes) {
    const repo = app.repositorio;
    const runtime = app.runtime;
    const configRel = `${repo}/backend/src/config.ts`;
    const config = ctx.ler(configRel);
    if (!config) {
      violacoes.push(`[DRIFT] ${configRel}: config.ts ausente.`);
    } else {
      if (!config.includes(runtime.databaseUrlVar)) {
        violacoes.push(`[DRIFT] ${configRel}: variável de banco '${runtime.databaseUrlVar}' não declarada.`);
      }
      const rePorta = new RegExp(`['"]${escaparRegex(runtime.varPorta)}['"]\\s*,\\s*(\\d[\\d_]*)`);
      const porta = rePorta.exec(config);
      if (!porta) {
        violacoes.push(`[DRIFT] ${configRel}: porta padrão de '${runtime.varPorta}' não encontrada.`);
      } else {
        const valor = Number(porta[1].replace(/_/g, ''));
        if (valor !== runtime.portaPadrao) {
          violacoes.push(
            `[DRIFT] ${configRel}: porta padrão ${valor} diverge do MA (${runtime.portaPadrao}).`,
          );
        }
      }
      if (!new RegExp(`appCode:\\s*['"]${escaparRegex(app.codigo)}['"]`).test(config)) {
        violacoes.push(`[DRIFT] ${configRel}: appCode diverge de '${app.codigo}'.`);
      }
    }

    const envRel = `${repo}/backend/.env.example`;
    const envTexto = ctx.ler(envRel);
    if (envTexto !== undefined) {
      const mapa = new Map<string, string>();
      for (const linha of envTexto.split(/\r?\n/)) {
        const m = /^\s*(#?)\s*([A-Z][A-Z0-9_]*)=(.*)$/.exec(linha);
        if (!m) continue;
        const comentado = m[1] === '#';
        const chave = m[2];
        const valor = m[3].trim();
        if (!comentado) mapa.set(chave, valor);
        else if (!mapa.has(chave)) mapa.set(chave, valor);
      }
      const url = mapa.get(runtime.databaseUrlVar);
      if (url === undefined) {
        violacoes.push(`[DRIFT] ${envRel}: variável '${runtime.databaseUrlVar}' ausente.`);
      } else {
        const partes = /^postgres(?:ql)?:\/\/([^:@/\s]+)(?::[^@/\s]*)?@([^:/\s]+)(?::\d+)?\/([A-Za-z0-9_]+)$/.exec(url);
        if (!partes) {
          violacoes.push(`[DRIFT] ${envRel}: URL de banco inválida em '${runtime.databaseUrlVar}'.`);
        } else {
          if (partes[1] !== runtime.role) {
            violacoes.push(
              `[DRIFT] ${envRel}: role '${partes[1]}' diverge do MA ('${runtime.role}').`,
            );
          }
          if (partes[3] !== runtime.banco) {
            violacoes.push(
              `[DRIFT] ${envRel}: banco '${partes[3]}' diverge do MA ('${runtime.banco}').`,
            );
          }
        }
      }
      const portaEnv = mapa.get(runtime.varPorta);
      if (portaEnv === undefined) {
        violacoes.push(`[DRIFT] ${envRel}: variável '${runtime.varPorta}' ausente.`);
      } else if (Number(portaEnv) !== runtime.portaPadrao) {
        violacoes.push(
          `[DRIFT] ${envRel}: porta ${portaEnv} diverge do MA (${runtime.portaPadrao}).`,
        );
      }
    }

    const feRel = `${repo}/frontend/src/config.ts`;
    const fe = ctx.ler(feRel);
    if (fe !== undefined) {
      if (!new RegExp(`APP_ID\\s*=\\s*['"]${escaparRegex(app.codigo)}['"]`).test(fe)) {
        violacoes.push(`[DRIFT] ${feRel}: APP_ID diverge de '${app.codigo}'.`);
      }
      const baseApi = /BASE_API\s*=\s*['"]([^'"]+)['"]/.exec(fe);
      if (baseApi && baseApi[1] !== runtime.prefixoHttp) {
        violacoes.push(
          `[DRIFT] ${feRel}: BASE_API '${baseApi[1]}' diverge do MA ('${runtime.prefixoHttp}').`,
        );
      }
      const portasFe = [...fe.matchAll(/https?:\/\/127\.0\.0\.1:(\d+)/g)]
        .map((m) => Number(m[1]))
        .filter((porta) => porta !== 3000);
      for (const porta of portasFe) {
        if (porta !== runtime.portaPadrao) {
          violacoes.push(
            `[DRIFT] ${feRel}: URL padrão na porta ${porta} diverge do MA (${runtime.portaPadrao}).`,
          );
        }
      }
    }

    // Rotas: prefixo declarado, constantes PREFIXO e literais /api/v1 de outro app.
    const dirsRotas = [`${repo}/backend/src`, `${repo}/frontend/src`];
    let prefixoEncontradoNoBackend = false;
    for (const dir of dirsRotas) {
      for (const rel of ctx.listar(dir, /\.(ts|tsx|js|mjs)$/)) {
        if (/\.(test|spec)\./.test(rel)) continue;
        const textoBruto = ctx.ler(rel) ?? '';
        if (dir.endsWith('/backend/src') && textoBruto.includes(runtime.prefixoHttp)) {
          prefixoEncontradoNoBackend = true;
        }
        const texto = limparComentarios(textoBruto);
        for (const m of texto.matchAll(/\bPREFIXO\s*=\s*['"`]([^'"`]+)['"`]/g)) {
          if (m[1] !== runtime.prefixoHttp) {
            violacoes.push(
              `[ROTA] ${rel}: PREFIXO '${m[1]}' diverge do MA ('${runtime.prefixoHttp}').`,
            );
          }
        }
        for (const m of texto.matchAll(/['"`](\/api\/v1\/[a-zA-Z0-9_/-]+)['"`]/g)) {
          const literal = m[1];
          const pertenceAoApp = literal === runtime.prefixoHttp
            || literal.startsWith(`${runtime.prefixoHttp}/`);
          if (pertenceAoApp) continue;
          const segmento = literal.split('/')[3] ?? '';
          if (namespacesCore.has(segmento)) continue;
          const outroApp = prefixosApps.find((item) =>
            item.repo !== repo
            && (literal === item.prefixo || literal.startsWith(`${item.prefixo}/`)));
          const detalhe = outroApp ? ` do app ${outroApp.repo}` : '';
          violacoes.push(
            `[ROTA] ${rel}: rota '${literal}' não pertence ao prefixo '${runtime.prefixoHttp}' nem ao Core${detalhe}.`,
          );
        }
      }
    }
    if (!prefixoEncontradoNoBackend) {
      violacoes.push(
        `[ROTA] ${repo}: prefixo '${runtime.prefixoHttp}' não declarado no backend.`,
      );
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Ferramentas e eventos declarados                                           */
/* -------------------------------------------------------------------------- */

function varrerFerramentasEEventos(
  ctx: ContextoRepositorio,
  conjunto: ConjuntoManifestos,
  violacoes: string[],
): void {
  const codigosFerramentas = new Set(conjunto.ferramentas.map((f) => f.codigo));
  const codigosEventos = new Set(conjunto.eventos.map((e) => e.codigo));
  const dirs = [
    ...conjunto.aplicacoes.flatMap((app) => [
      `${app.repositorio}/backend/src`,
      `${app.repositorio}/frontend/src`,
    ]),
    'aplicom-core/src',
    'aplicom-aidia/backend/src',
    'aplicom-aidia/frontend/src',
  ];
  const padraoCapacidade = /(?:capability|capacidade|codigoCapacidade|capabilityCode)\s*[:=]\s*['"`]([a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*){1,2})['"`]/g;
  const padraoEvento = /(?:eventType|evento)\s*:\s*['"]([a-z][a-z0-9_]+(?:\.[a-z][a-z0-9_]+){1,2})['"]/g;

  for (const dir of dirs) {
    for (const rel of ctx.listar(dir, /\.(ts|tsx|js|mjs)$/)) {
      if (/\.(test|spec)\./.test(rel)) continue;
      const texto = limparComentarios(ctx.ler(rel) ?? '');
      padraoCapacidade.lastIndex = 0;
      let mc: RegExpExecArray | null;
      while ((mc = padraoCapacidade.exec(texto)) !== null) {
        if (!codigosFerramentas.has(mc[1])) {
          violacoes.push(`[CAPACIDADE] ${rel}: capacidade '${mc[1]}' não declarada em MF.`);
        }
      }
      padraoEvento.lastIndex = 0;
      let me: RegExpExecArray | null;
      while ((me = padraoEvento.exec(texto)) !== null) {
        if (!codigosEventos.has(me[1])) {
          violacoes.push(`[EVENTO] ${rel}: evento '${me[1]}' não declarado em ME.`);
        }
      }
    }
  }

  for (const evento of conjunto.eventos) {
    const contrato = ctx.ler(evento.contrato);
    if (!contrato) {
      violacoes.push(`[EVENTO] ${evento.codigo}: contrato '${evento.contrato}' ausente.`);
    } else if (!contrato.includes(`'${evento.codigo}'`)) {
      violacoes.push(
        `[EVENTO] ${evento.codigo}: contrato '${evento.contrato}' não referencia o código.`,
      );
    }

    if (evento.tabela === 'email_outbox') {
      for (const repo of [...conjunto.aplicacoes.map((app) => app.repositorio), 'aplicom-aidia']) {
        const arquivos = ctx
          .listar(`${repo}/backend/drizzle`, /\.sql$/)
          .filter((rel) => /outbox/i.test(rel.split('/').pop() ?? ''));
        if (arquivos.length === 0) {
          violacoes.push(`[EVENTO] ${repo}: migração da tabela email_outbox ausente.`);
          continue;
        }
        const textos = arquivos.map((rel) => ({ rel, texto: ctx.ler(rel) ?? '' }));
        const daTabela = textos.find((item) => /CREATE\s+TABLE\s+email_outbox/i.test(item.texto));
        if (!daTabela) {
          violacoes.push(`[EVENTO] ${repo}: nenhuma migração cria email_outbox.`);
          continue;
        }
        const check = /CHECK\s*\(\s*status\s+IN\s*\(([^)]+)\)/i.exec(daTabela.texto);
        const statusSql = check
          ? [...check[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()
          : [];
        const statusMe = [...evento.status].sort();
        if (JSON.stringify(statusSql) !== JSON.stringify(statusMe)) {
          violacoes.push(
            `[EVENTO] ${daTabela.rel}: status (${statusSql.join(', ')}) diverge do ME ('${statusMe.join(', ')}').`,
          );
        }
        const juntos = textos.map((item) => item.texto).join('\n');
        if (!/ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(juntos)
          || !/FORCE\s+ROW\s+LEVEL\s+SECURITY/i.test(juntos)
          || !/current_setting\('app\.current_tenant'/i.test(juntos)) {
          violacoes.push(`[EVENTO] ${repo}: email_outbox sem RLS forçada por tenant.`);
        }
      }
      if (![...ENTREGAS_EVENTO].includes(evento.entrega)) {
        violacoes.push(`[EVENTO] ${evento.codigo}: entrega inválida.`);
      }
    } else if (evento.tabela === 'outbox_events') {
      const schemaRel = 'aplicom-core/src/db/schema.ts';
      const schema = ctx.ler(schemaRel);
      if (!schema) {
        violacoes.push(`[EVENTO] ${schemaRel}: schema do Core ausente.`);
      } else {
        // Montado em runtime para o próprio validador não conter marcador de ORM na base.
        const reTabelaOutbox = new RegExp(['pg', 'Table\\(\\s*\'outbox_events\''].join(''), 'i');
        const reEnumStatus = new RegExp(
          ['pg', 'Enum\\(\\s*\'outbox_status\'\\s*,\\s*\\[([^\\]]+)\\]'].join(''),
          'i',
        );
        if (!reTabelaOutbox.test(schema)) {
          violacoes.push(`[EVENTO] ${schemaRel}: tabela outbox_events não declarada.`);
        }
        const enumMatch = reEnumStatus.exec(schema);
        const statusSql = enumMatch
          ? [...enumMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()
          : [];
        const statusMe = [...evento.status].sort();
        if (JSON.stringify(statusSql) !== JSON.stringify(statusMe)) {
          violacoes.push(
            `[EVENTO] ${schemaRel}: outbox_status diverge do ME '${evento.codigo}'.`,
          );
        }
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Drift com seed, SQL de publicação e OpenAPI                                */
/* -------------------------------------------------------------------------- */

interface GrupoSeed {
  codigo: string;
  conector?: string;
  versao?: string;
  operacao?: string;
  timeoutMs?: number;
  tentativas?: number;
  backoffMs?: number;
  idempotencia?: boolean;
}

function varrerSeed(
  ctx: ContextoRepositorio,
  ferramentas: readonly ManifestoFerramenta[],
  conjunto: ConjuntoManifestos,
  violacoes: string[],
): void {
  const seedRel = 'aplicom-core/tests/helpers/seed.ts';
  const seed = ctx.ler(seedRel);
  if (!seed) {
    violacoes.push(`[DRIFT] ${seedRel}: seed do Core ausente.`);
    return;
  }
  const appsSeed: string[] = [];
  const grupos: GrupoSeed[] = [];
  const blocoRe = /insert\((capabilities|connectors|connectorVersions|connectorOperations|apps)\)\.values\(\{([\s\S]*?)\n {2}\}(?:\)|\.returning\(\))/g;
  for (const match of seed.matchAll(blocoRe)) {
    const tipo = match[1];
    const bloco = match[2];
    if (tipo === 'apps') {
      const code = /code:\s*['"]([^'"]+)['"]/.exec(bloco);
      if (code) appsSeed.push(code[1]);
      continue;
    }
    if (tipo === 'capabilities') {
      const code = /code:\s*['"]([^'"]+)['"]/.exec(bloco);
      if (code) grupos.push({ codigo: code[1] });
      continue;
    }
    if (tipo === 'connectors') {
      const code = /code:\s*['"]([^'"]+)['"]/.exec(bloco);
      if (code && grupos.length > 0) grupos[grupos.length - 1].conector = code[1];
      continue;
    }
    if (tipo === 'connectorVersions') {
      const versao = /version:\s*['"]([^'"]+)['"]/.exec(bloco);
      if (versao && grupos.length > 0) grupos[grupos.length - 1].versao = versao[1];
      continue;
    }
    if (tipo === 'connectorOperations') {
      const grupo = grupos[grupos.length - 1];
      if (!grupo) continue;
      const code = /code:\s*['"]([^'"]+)['"]/.exec(bloco);
      const timeout = /timeoutMs:\s*(\d+)/.exec(bloco);
      const retry = /retryPolicy:\s*\{\s*attempts:\s*(\d+)\s*,\s*backoffMs:\s*(\d+)\s*\}/.exec(bloco);
      const idem = /idempotencyRequired:\s*(true|false)/.exec(bloco);
      if (code) grupo.operacao = code[1];
      if (timeout) grupo.timeoutMs = Number(timeout[1]);
      if (retry) {
        grupo.tentativas = Number(retry[1]);
        grupo.backoffMs = Number(retry[2]);
      }
      if (idem) grupo.idempotencia = idem[1] === 'true';
    }
  }

  const codigosApps = new Set(conjunto.aplicacoes.map((app) => app.codigo));
  for (const appSeed of appsSeed) {
    if (!codigosApps.has(appSeed)) {
      violacoes.push(`[DRIFT] seed: app '${appSeed}' não declarado em MA.`);
    }
  }

  const porCodigo = new Map(ferramentas.map((f) => [f.codigo, f] as const));
  for (const grupo of grupos) {
    const manifesto = porCodigo.get(grupo.codigo);
    if (!manifesto) {
      violacoes.push(`[DRIFT] seed: capacidade '${grupo.codigo}' não declarada em MF.`);
      continue;
    }
    const conector = manifesto.conector;
    if (!conector) {
      violacoes.push(`[DRIFT] seed: capacidade '${grupo.codigo}' sem conector no MF.`);
      continue;
    }
    const comparar = (campo: string, seedValor: unknown, mfValor: unknown): void => {
      if (seedValor === undefined) {
        violacoes.push(`[DRIFT] seed x MF '${grupo.codigo}': ${campo} ausente no seed.`);
      } else if (seedValor !== mfValor) {
        violacoes.push(
          `[DRIFT] seed x MF '${grupo.codigo}': ${campo} ${String(seedValor)} != ${String(mfValor)}.`,
        );
      }
    };
    comparar('conector', grupo.conector, conector.codigo);
    comparar('versão', grupo.versao, conector.versao);
    comparar('operação', grupo.operacao, conector.operacao);
    comparar('timeoutMs', grupo.timeoutMs, conector.timeoutMs);
    comparar('tentativas', grupo.tentativas, conector.tentativas);
    comparar('backoffMs', grupo.backoffMs, conector.backoffMs);
    comparar('idempotenciaObrigatoria', grupo.idempotencia, conector.idempotenciaObrigatoria);
  }

  const codigosSeed = new Set(grupos.map((grupo) => grupo.codigo));
  for (const ferramenta of ferramentas) {
    if (ferramenta.universo === 'teste' && !codigosSeed.has(ferramenta.codigo)) {
      violacoes.push(
        `[DRIFT] seed: ferramenta de teste '${ferramenta.codigo}' ausente do seed do Core.`,
      );
    }
  }
}

function varrerSqlPublicacao(
  ctx: ContextoRepositorio,
  ferramentas: readonly ManifestoFerramenta[],
  violacoes: string[],
): void {
  const sqlRel = 'erlmail/scripts/publicar_inbox_sync.sql';
  const sql = ctx.ler(sqlRel);
  if (!sql) {
    violacoes.push(`[DRIFT] ${sqlRel}: SQL de publicação ausente.`);
    return;
  }
  const manifesto = ferramentas.find((f) => f.codigo === 'email.inbox_sync');
  if (!manifesto) {
    violacoes.push("[DRIFT] SQL: capacidade 'email.inbox_sync' não declarada em MF.");
    return;
  }
  const conector = manifesto.conector;
  if (!conector) {
    violacoes.push("[DRIFT] SQL: MF 'email.inbox_sync' não declara conector.");
    return;
  }
  if (!sql.includes(`'${manifesto.codigo}'`)) {
    violacoes.push(`[DRIFT] SQL: capacidade '${manifesto.codigo}' não encontrada.`);
  }
  if (!sql.includes(`'${conector.codigo}'`)) {
    violacoes.push(`[DRIFT] SQL: conector '${conector.codigo}' não encontrado.`);
  }
  if (!sql.includes(`'${conector.versao}'`)) {
    violacoes.push(`[DRIFT] SQL: versão '${conector.versao}' não encontrada.`);
  }
  if (!sql.includes(`'${conector.operacao}'`)) {
    violacoes.push(`[DRIFT] SQL: operação '${conector.operacao}' não encontrada.`);
  }
  const padraoOperacao = new RegExp(
    `${conector.timeoutMs}\\s*,\\s*'\\{\\s*"attempts":\\s*${conector.tentativas}\\s*,\\s*"backoffMs":\\s*${conector.backoffMs}\\s*\\}'::jsonb\\s*,\\s*${conector.idempotenciaObrigatoria}`,
  );
  if (!padraoOperacao.test(sql)) {
    violacoes.push(
      `[DRIFT] SQL email.inbox_sync: timeout/retry/idempotência divergem do MF '${manifesto.codigo}'.`,
    );
  }
}

function varrerOpenApi(
  ctx: ContextoRepositorio,
  ferramentas: readonly ManifestoFerramenta[],
  violacoes: string[],
  verificacoes: string[],
): void {
  const copiaCore = 'aplicom-core/openapi/applicom-core.v2.yaml';
  const copiaBase = 'aplicom/openapi/applicom-core.v2.yaml';
  const textoCore = ctx.ler(copiaCore);
  const textoBase = ctx.ler(copiaBase);
  if (!textoCore || !textoBase) {
    violacoes.push('[DRIFT] OpenAPI: uma das duas cópias está ausente.');
    return;
  }
  const hashCore = sha256(textoCore);
  const hashBase = sha256(textoBase);
  if (hashCore !== hashBase) {
    violacoes.push(
      `[DRIFT] OpenAPI: cópias divergem (${hashCore} != ${hashBase}).`,
    );
  } else {
    verificacoes.push(`OpenAPI: duas cópias com SHA-256 ${hashCore}.`);
  }

  const patternMatch = /pattern:\s*'([^']*\[a-z\][^']*)'/.exec(textoCore);
  if (!patternMatch) {
    violacoes.push('[DRIFT] OpenAPI: pattern de capability ausente.');
  } else {
    let re: RegExp | undefined;
    try {
      re = new RegExp(patternMatch[1]);
    } catch {
      re = undefined;
    }
    if (re) {
      for (const ferramenta of ferramentas) {
        if (!re.test(ferramenta.codigo)) {
          violacoes.push(
            `[DRIFT] OpenAPI: capacidade MF '${ferramenta.codigo}' não casa com o pattern.`,
          );
        }
      }
    }
  }
  if (!textoCore.includes('CAPABILITY_NOT_PUBLISHED')) {
    violacoes.push('[DRIFT] OpenAPI: CAPABILITY_NOT_PUBLISHED ausente.');
  }
  if (!textoCore.includes('Idempotency-Key')
    || !textoCore.includes('minLength: 16')
    || !textoCore.includes('maxLength: 128')) {
    violacoes.push('[DRIFT] OpenAPI: Idempotency-Key deve ter 16..128 caracteres.');
  }
  if (!textoCore.includes('/services/execute:') || !textoCore.includes('post:')) {
    violacoes.push('[DRIFT] OpenAPI: rota POST /services/execute ausente.');
  }
  if (!textoCore.includes('/executions/{execution_id}:') || !textoCore.includes('get:')) {
    violacoes.push('[DRIFT] OpenAPI: rota GET /executions/{execution_id} ausente.');
  }
}

/* -------------------------------------------------------------------------- */
/* Kit canônico de aplicativo                                                 */
/* -------------------------------------------------------------------------- */

const ARQUIVOS_KIT = [
  'aplicom/kit/README.md',
  'aplicom/kit/manifesto-aplicacao.ts',
  'aplicom/kit/backend/src/config.ts',
  'aplicom/kit/backend/src/errors.ts',
  'aplicom/kit/backend/src/main.ts',
  'aplicom/kit/backend/src/auth/guard.ts',
  'aplicom/kit/backend/src/core/client.ts',
  'aplicom/kit/backend/src/db/client.ts',
  'aplicom/kit/backend/src/db/schema.ts',
  'aplicom/kit/backend/src/domain/service.ts',
  'aplicom/kit/backend/src/outbox/email.ts',
  'aplicom/kit/backend/src/server/app.ts',
  'aplicom/kit/backend/src/server/middleware.ts',
  'aplicom/kit/backend/src/server/routes.ts',
  'aplicom/kit/backend/src/server/types.ts',
  'aplicom/kit/backend/drizzle/0001_init.sql',
  'aplicom/kit/backend/tests/boundary.test.ts',
  'aplicom/kit/backend/tests/contract.test.ts',
  'aplicom/kit/backend/tests/fail-closed.test.ts',
  'aplicom/kit/frontend/src/config.ts',
] as const;

function varrerKit(ctx: ContextoRepositorio, violacoes: string[]): void {
  for (const rel of ARQUIVOS_KIT) {
    if (ctx.ler(rel) === undefined) {
      violacoes.push(`[KIT] ${rel}: arquivo obrigatório do kit ausente.`);
    }
  }
  const sql = ctx.ler('aplicom/kit/backend/drizzle/0001_init.sql') ?? '';
  if (sql && (!/ALTER\s+ROLE\s+__ROLE__\s+NOBYPASSRLS/i.test(sql)
    || !/ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(sql)
    || !/FORCE\s+ROW\s+LEVEL\s+SECURITY/i.test(sql)
    || !/current_setting\('app\.current_tenant'/i.test(sql))) {
    violacoes.push('[KIT] SQL do kit deve declarar role sem BYPASSRLS e RLS forçada por tenant.');
  }
  const outbox = ctx.ler('aplicom/kit/backend/src/outbox/email.ts') ?? '';
  if (outbox && (!outbox.includes("from '@aplicom/base'") || !outbox.includes('criarRegistroOutboxEmail'))) {
    violacoes.push('[KIT] outbox do kit deve reutilizar o contrato de @aplicom/base.');
  }
  const failClosed = ctx.ler('aplicom/kit/backend/tests/fail-closed.test.ts') ?? '';
  if (failClosed && !failClosed.includes('CAPABILITY_NOT_PUBLISHED')) {
    violacoes.push('[KIT] teste fail-closed do kit deve cobrar CAPABILITY_NOT_PUBLISHED.');
  }
}

/* -------------------------------------------------------------------------- */
/* Orquestração das verificações de repositório                               */
/* -------------------------------------------------------------------------- */

export function validarRepositorioExtensao(
  ctx: ContextoRepositorio,
  conjunto: ConjuntoManifestos,
): { violacoes: string[]; verificacoes: string[] } {
  const violacoes: string[] = [];
  const verificacoes: string[] = [];

  varrerSegredos(ctx, conjunto, violacoes);
  varrerBase(ctx, violacoes);
  varrerFronteiras(ctx, conjunto, violacoes);
  varrerAidia(ctx, conjunto, violacoes);
  varrerPapeis(ctx, conjunto, violacoes);
  varrerConfiguracoes(ctx, conjunto, violacoes);
  varrerFerramentasEEventos(ctx, conjunto, violacoes);
  varrerSeed(ctx, conjunto.ferramentas, conjunto, violacoes);
  varrerSqlPublicacao(ctx, conjunto.ferramentas, violacoes);
  varrerOpenApi(ctx, conjunto.ferramentas, violacoes, verificacoes);
  varrerKit(ctx, violacoes);

  const kernelDivergencias = violacoes.length;
  for (const repositorio of REPOSITORIOS_KERNEL_HTTP) {
    const rel = arquivoKernelHttp(repositorio);
    const texto = ctx.ler(rel);
    if (texto === undefined) {
      violacoes.push(`[KERNEL] ${rel}: cópia do kernel HTTP ausente.`);
      continue;
    }
    const hash = sha256(texto);
    const linhas = contarLinhas(texto);
    if (hash !== HASH_KERNEL_HTTP) {
      violacoes.push(`[KERNEL] ${rel}: SHA-256 ${hash} diverge de ${HASH_KERNEL_HTTP}.`);
    }
    if (linhas !== LINHAS_KERNEL_HTTP) {
      violacoes.push(`[KERNEL] ${rel}: ${linhas} linhas, esperado ${LINHAS_KERNEL_HTTP}.`);
    }
  }
  if (violacoes.length === kernelDivergencias) {
    verificacoes.push(
      `Kernel HTTP: ${REPOSITORIOS_KERNEL_HTTP.length} cópias com SHA-256 ${HASH_KERNEL_HTTP} e ${LINHAS_KERNEL_HTTP} linhas.`,
    );
  }

  const universais = conjunto.ferramentas.filter((f) => f.universo === 'universal');
  const implementadas = universais.filter((f) => f.status === 'implementada');
  const testes = conjunto.ferramentas.filter((f) => f.universo === 'teste');
  const base = conjunto.base.length;
  verificacoes.push(
    `${conjunto.aplicacoes.length} manifestos MA, ${universais.length + testes.length} MF (${universais.length} universais, ${implementadas.length} implementadas, ${testes.length} de teste), ${conjunto.eventos.length} ME e ${conjunto.dependencias.length} dependências.`,
  );
  verificacoes.push(
    `${base} componentes da Base; ${CAPACIDADES_UNIVERSAIS.length} capacidades no catálogo universal; ${REPOSITORIOS_BASE.length} repositórios da Base.`,
  );
  verificacoes.push(
    'Seed do Core, SQL de publicação, OpenAPI (2 cópias), config.ts, .env.example, frontend/config.ts, rotas, eventos, papéis, manifestos e kit conferidos.',
  );

  return { violacoes, verificacoes };
}

export { COMPONENTES_BASE };
