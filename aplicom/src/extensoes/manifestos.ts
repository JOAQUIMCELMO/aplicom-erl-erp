import {
  ALIASES_APLICATIVOS,
  APLICATIVOS_OFICIAIS,
  DEPENDENCIAS_APLICATIVOS,
} from '../motor/aplicativos.js';
import {
  CAPACIDADES_UNIVERSAIS,
  type CapacidadeUniversal,
} from '../motor/capacidades.js';
import { MANIFESTOS_APLICACOES, ORDEM_PERFIS } from '../motor/manifestos/aplicacoes/indice.js';
import { DEPENDENCIAS_MANIFESTADAS } from '../motor/manifestos/dependencias.js';
import { MANIFESTOS_FERRAMENTAS } from '../motor/manifestos/ferramentas/indice.js';
import type { ManifestoFerramenta } from '../motor/manifestos/tipos.js';
import { PERFIS_APLICATIVOS } from '../motor/perfis.js';
import {
  BACKOFF_MAX_MS,
  BACKOFF_MIN_MS,
  CATEGORIAS_APLICACAO,
  ENTREGAS_EVENTO,
  FATIAS_BASE,
  PADRAO_BANCO,
  PADRAO_CODIGO_APLICACAO,
  PADRAO_CODIGO_CAPACIDADE,
  PADRAO_CODIGO_CONECTOR,
  PADRAO_OPERACAO,
  PADRAO_PREFIXO_HTTP,
  PADRAO_ROLE,
  PADRAO_VAR_AMBIENTE,
  PADRAO_VERSAO,
  PORTAS_BASE,
  PREFIXOS_CORE,
  STATUS_CAPACIDADE,
  TENTATIVAS_MAX,
  TENTATIVAS_MIN,
  TIMEOUT_MAX_MS,
  TIMEOUT_MIN_MS,
  TIPOS_DEPENDENCIA,
  UNIVERSOS_FERRAMENTA,
  VIAS_DEPENDENCIA,
  type ConjuntoManifestos,
} from './tipos.js';

function contem(lista: readonly string[], valor: string): boolean {
  return lista.includes(valor);
}

function duplicados(valores: readonly string[]): string[] {
  const vistos = new Set<string>();
  const repetidos = new Set<string>();
  for (const valor of valores) {
    if (vistos.has(valor)) repetidos.add(valor);
    vistos.add(valor);
  }
  return [...repetidos].sort();
}

function inteiroNoIntervalo(valor: unknown, minimo: number, maximo: number): valor is number {
  return typeof valor === 'number'
    && Number.isInteger(valor)
    && valor >= minimo
    && valor <= maximo;
}

/** Derivação pura usada pelo catálogo e conferida pelo validador. */
export function derivarCapacidadesUniversais(
  ferramentas: readonly ManifestoFerramenta[],
): CapacidadeUniversal[] {
  return ferramentas
    .filter((manifesto) => manifesto.universo === 'universal')
    .map((manifesto) => ({
      codigo: manifesto.codigo,
      status: manifesto.status,
      descricao: manifesto.descricao,
      documentacaoOficial: manifesto.documentacaoOficial,
    }));
}

function prefixosColidem(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

/**
 * Regras puras dos manifestos MA, MF e ME, dependências e ordem de perfis.
 * Não lê arquivos: é o núcleo testável do validador único de extensão.
 */
export function validarManifestos(conjunto: ConjuntoManifestos): string[] {
  const violacoes: string[] = [];
  const { aplicacoes, ferramentas, eventos, dependencias, ordemPerfis, base } = conjunto;

  /* ---------- Base ---------- */
  const baseCodigos = new Map<string, string>();
  const baseNomesNormalizados = new Set<string>();
  for (const componente of base) {
    baseCodigos.set(componente.codigo.toLowerCase(), componente.codigo);
    baseNomesNormalizados.add(componente.codigo.toLowerCase());
    baseNomesNormalizados.add(componente.nome.toLowerCase());
    for (const alias of componente.aliases) {
      baseNomesNormalizados.add(alias.toLowerCase());
    }
  }

  /* ---------- MA ---------- */
  const codigosAplicacoes = aplicacoes.map((app) => app.codigo);
  for (const repetido of duplicados(codigosAplicacoes)) {
    violacoes.push(`[MA] código de aplicação duplicado: ${repetido}.`);
  }

  const aliasesVistos = new Map<string, string>();
  const repositoriosVistos = new Map<string, string>();
  const portasApps = new Map<number, string>();
  const prefixosApps = new Map<string, string>();
  const codigosAppSet = new Set(codigosAplicacoes);

  for (const app of aplicacoes) {
    const rotulo = app.codigo || '<sem código>';

    if (!app.codigo || !PADRAO_CODIGO_APLICACAO.test(app.codigo)) {
      violacoes.push(`[MA] ${rotulo}: código deve casar ${PADRAO_CODIGO_APLICACAO}.`);
    }
    if (baseNomesNormalizados.has(app.codigo.toLowerCase())) {
      violacoes.push(`[MA] ${rotulo}: código colide com componente da Base.`);
    }
    if (!app.nomeOficial || app.nomeOficial.trim() === '') {
      violacoes.push(`[MA] ${rotulo}: nomeOficial é obrigatório.`);
    }
    if (!contem(CATEGORIAS_APLICACAO, app.categoria)) {
      violacoes.push(`[MA] ${rotulo}: categoria inválida '${String(app.categoria)}'.`);
    }
    if (!app.repositorio || !/^[A-Za-z0-9_-]+$/.test(app.repositorio)) {
      violacoes.push(`[MA] ${rotulo}: repositório inválido '${String(app.repositorio)}'.`);
    } else {
      const chaveRepo = app.repositorio.toLowerCase();
      if (baseCodigos.has(chaveRepo) || baseNomesNormalizados.has(chaveRepo)) {
        violacoes.push(`[MA] ${rotulo}: repositório '${app.repositorio}' colide com a Base.`);
      }
      const anterior = repositoriosVistos.get(chaveRepo);
      if (anterior !== undefined) {
        violacoes.push(`[MA] ${rotulo}: repositório '${app.repositorio}' duplicado com ${anterior}.`);
      }
      repositoriosVistos.set(chaveRepo, rotulo);
    }
    if (!app.publico || app.publico.trim() === '') {
      violacoes.push(`[MA] ${rotulo}: público é obrigatório.`);
    }

    const fatias = app.fatiasBase;
    if (!Array.isArray(fatias) || fatias.length === 0) {
      violacoes.push(`[MA] ${rotulo}: fatiasBase deve listar ao menos uma fatia.`);
    } else {
      for (const fatia of fatias) {
        if (!contem(FATIAS_BASE, fatia)) {
          violacoes.push(`[MA] ${rotulo}: fatia de Base desconhecida '${String(fatia)}'.`);
        }
      }
      for (const fatia of duplicados(fatias)) {
        violacoes.push(`[MA] ${rotulo}: fatia de Base duplicada '${fatia}'.`);
      }
    }

    const nomesParticularidades = app.particularidades.map((item) => item.nome);
    for (const repetido of duplicados(nomesParticularidades)) {
      violacoes.push(`[MA] ${rotulo}: particularidade duplicada '${repetido}'.`);
    }
    for (const item of app.particularidades) {
      if (item.isolamento !== 'backend_do_aplicativo') {
        violacoes.push(
          `[MA] ${rotulo}: particularidade '${item.nome}' precisa isolar no backend do aplicativo.`,
        );
      }
    }
    if (app.particularidades.length > 0 && (!app.backendProprio || !app.bancoProprio)) {
      violacoes.push(
        `[MA] ${rotulo}: particularidades exigem backendProprio e bancoProprio verdadeiros.`,
      );
    }

    const aliases = app.aliases ?? [];
    for (const alias of aliases) {
      if (!PADRAO_CODIGO_APLICACAO.test(alias)) {
        violacoes.push(`[MA] ${rotulo}: alias inválido '${alias}'.`);
      }
      const chaveAlias = alias.toLowerCase();
      if (baseNomesNormalizados.has(chaveAlias)) {
        violacoes.push(`[MA] ${rotulo}: alias '${alias}' colide com componente da Base.`);
      }
      if (codigosAppSet.has(alias)) {
        violacoes.push(`[MA] ${rotulo}: alias '${alias}' colide com código de aplicação.`);
      }
      const anterior = aliasesVistos.get(chaveAlias);
      if (anterior !== undefined) {
        violacoes.push(`[MA] ${rotulo}: alias '${alias}' duplicado com ${anterior}.`);
      }
      aliasesVistos.set(chaveAlias, rotulo);
    }

    const runtime = app.runtime;
    if (!runtime) {
      violacoes.push(`[MA] ${rotulo}: runtime obrigatório.`);
    } else {
      if (!inteiroNoIntervalo(runtime.portaPadrao, 1, 65_535)) {
        violacoes.push(`[MA] ${rotulo}: porta padrão inválida (${String(runtime.portaPadrao)}).`);
      } else {
        const basePorta = Object.entries(PORTAS_BASE)
          .find(([, porta]) => porta === runtime.portaPadrao);
        if (basePorta) {
          violacoes.push(
            `[MA] ${rotulo}: porta ${runtime.portaPadrao} colide com a Base ${basePorta[0]}.`,
          );
        }
        const anterior = portasApps.get(runtime.portaPadrao);
        if (anterior !== undefined) {
          violacoes.push(
            `[MA] ${rotulo}: porta ${runtime.portaPadrao} duplicada com ${anterior}.`,
          );
        }
        portasApps.set(runtime.portaPadrao, rotulo);
      }

      if (!PADRAO_VAR_AMBIENTE.test(runtime.varPorta)) {
        violacoes.push(`[MA] ${rotulo}: variável de porta inválida '${String(runtime.varPorta)}'.`);
      }
      if (!PADRAO_PREFIXO_HTTP.test(runtime.prefixoHttp)) {
        violacoes.push(`[MA] ${rotulo}: prefixo HTTP inválido '${String(runtime.prefixoHttp)}'.`);
      } else {
        for (const prefixoCore of PREFIXOS_CORE) {
          if (prefixosColidem(runtime.prefixoHttp, prefixoCore)) {
            violacoes.push(
              `[MA] ${rotulo}: prefixo '${runtime.prefixoHttp}' colide com o Core '${prefixoCore}'.`,
            );
          }
        }
        for (const [prefixo, anterior] of prefixosApps) {
          if (prefixosColidem(runtime.prefixoHttp, prefixo)) {
            violacoes.push(
              `[MA] ${rotulo}: prefixo '${runtime.prefixoHttp}' colide com ${anterior} ('${prefixo}').`,
            );
          }
        }
        prefixosApps.set(runtime.prefixoHttp, rotulo);
      }
      if (!PADRAO_VAR_AMBIENTE.test(runtime.databaseUrlVar)) {
        violacoes.push(
          `[MA] ${rotulo}: variável de banco inválida '${String(runtime.databaseUrlVar)}'.`,
        );
      }
      if (!PADRAO_BANCO.test(runtime.banco)) {
        violacoes.push(`[MA] ${rotulo}: banco inválido '${String(runtime.banco)}'.`);
      } else {
        const repetido = aplicacoes.find(
          (outro) => outro !== app && outro.runtime?.banco === runtime.banco,
        );
        if (repetido) {
          violacoes.push(
            `[MA] ${rotulo}: banco '${runtime.banco}' compartilhado com ${repetido.codigo}.`,
          );
        }
      }
      if (!PADRAO_ROLE.test(runtime.role)) {
        violacoes.push(`[MA] ${rotulo}: role inválida '${String(runtime.role)}'.`);
      }
    }
  }

  /* ---------- Perfis ---------- */
  const perfisVistos = new Set<string>();
  for (const codigo of ordemPerfis) {
    if (perfisVistos.has(codigo)) {
      violacoes.push(`[PERFIL] ordem de perfis duplicada: ${codigo}.`);
    }
    perfisVistos.add(codigo);
    if (!codigosAppSet.has(codigo)) {
      violacoes.push(`[PERFIL] ordem de perfis cita aplicação ausente em MA: ${codigo}.`);
    }
  }
  for (const app of aplicacoes) {
    if (!perfisVistos.has(app.codigo)) {
      violacoes.push(`[PERFIL] aplicação ${app.codigo} ausente da ordem de perfis.`);
    }
  }

  /* ---------- Dependências ---------- */
  const chavesDependencias = new Set<string>();
  for (const dependencia of dependencias) {
    const rotulo = `${dependencia.origem} -> ${dependencia.destino}`;
    if (!codigosAppSet.has(dependencia.origem)) {
      violacoes.push(`[DEPS] ${rotulo}: origem não é aplicação declarada em MA.`);
    }
    const destinoValido = codigosAppSet.has(dependencia.destino)
      || base.some((componente) => componente.codigo === dependencia.destino);
    if (!destinoValido) {
      violacoes.push(`[DEPS] ${rotulo}: destino não é aplicação nem componente da Base.`);
    }
    if (dependencia.origem === dependencia.destino) {
      violacoes.push(`[DEPS] ${rotulo}: aplicação não pode depender de si mesma.`);
    }
    if (!contem(TIPOS_DEPENDENCIA, dependencia.tipo)) {
      violacoes.push(`[DEPS] ${rotulo}: tipo inválido '${String(dependencia.tipo)}'.`);
    }
    if (!contem(VIAS_DEPENDENCIA, dependencia.via)) {
      violacoes.push(`[DEPS] ${rotulo}: via inválida '${String(dependencia.via)}'.`);
    }
    if (!dependencia.descricao || dependencia.descricao.trim() === '') {
      violacoes.push(`[DEPS] ${rotulo}: descrição obrigatória.`);
    }
    const chave = `${dependencia.origem}>${dependencia.destino}:${dependencia.tipo}:${dependencia.via}`;
    if (chavesDependencias.has(chave)) {
      violacoes.push(`[DEPS] ${rotulo}: dependência duplicada (${dependencia.tipo}/${dependencia.via}).`);
    }
    chavesDependencias.add(chave);
  }

  /* ---------- MF ---------- */
  const codigosFerramentas = ferramentas.map((ferramenta) => ferramenta.codigo);
  for (const repetido of duplicados(codigosFerramentas)) {
    violacoes.push(`[MF] código de ferramenta duplicado: ${repetido}.`);
  }

  for (const ferramenta of ferramentas) {
    const rotulo = ferramenta.codigo || '<sem código>';
    if (!ferramenta.codigo || !PADRAO_CODIGO_CAPACIDADE.test(ferramenta.codigo)) {
      violacoes.push(`[MF] ${rotulo}: código deve casar ${PADRAO_CODIGO_CAPACIDADE}.`);
    }
    if (!contem(UNIVERSOS_FERRAMENTA, ferramenta.universo)) {
      violacoes.push(`[MF] ${rotulo}: universo inválido '${String(ferramenta.universo)}'.`);
    }
    if (!contem(STATUS_CAPACIDADE, ferramenta.status)) {
      violacoes.push(`[MF] ${rotulo}: status inválido '${String(ferramenta.status)}'.`);
    }
    if (!ferramenta.descricao || ferramenta.descricao.trim() === '') {
      violacoes.push(`[MF] ${rotulo}: descrição obrigatória.`);
    }

    const conector = ferramenta.conector;
    if (ferramenta.status === 'implementada') {
      if (ferramenta.universo === 'universal') {
        if (ferramenta.documentacaoOficial !== true) {
          violacoes.push(`[MF] ${rotulo}: implementada exige documentacaoOficial.`);
        }
        if (ferramenta.autorizacaoErel !== true) {
          violacoes.push(`[MF] ${rotulo}: implementada exige autorizacaoErel.`);
        }
      }
      if (!conector) {
        violacoes.push(`[MF] ${rotulo}: implementada exige conector declarado.`);
      } else {
        if (!PADRAO_CODIGO_CONECTOR.test(conector.codigo)) {
          violacoes.push(`[MF] ${rotulo}: código de conector inválido '${String(conector.codigo)}'.`);
        }
        if (!PADRAO_VERSAO.test(conector.versao)) {
          violacoes.push(`[MF] ${rotulo}: versão de conector inválida '${String(conector.versao)}'.`);
        }
        if (!PADRAO_OPERACAO.test(conector.operacao)) {
          violacoes.push(`[MF] ${rotulo}: operação de conector inválida '${String(conector.operacao)}'.`);
        }
        if (!inteiroNoIntervalo(conector.timeoutMs, TIMEOUT_MIN_MS, TIMEOUT_MAX_MS)) {
          violacoes.push(
            `[MF] ${rotulo}: timeoutMs deve ser inteiro entre ${TIMEOUT_MIN_MS} e ${TIMEOUT_MAX_MS}.`,
          );
        }
        if (!inteiroNoIntervalo(conector.tentativas, TENTATIVAS_MIN, TENTATIVAS_MAX)) {
          violacoes.push(
            `[MF] ${rotulo}: tentativas deve ser inteiro entre ${TENTATIVAS_MIN} e ${TENTATIVAS_MAX}.`,
          );
        }
        if (!inteiroNoIntervalo(conector.backoffMs, BACKOFF_MIN_MS, BACKOFF_MAX_MS)) {
          violacoes.push(
            `[MF] ${rotulo}: backoffMs deve ser inteiro entre ${BACKOFF_MIN_MS} e ${BACKOFF_MAX_MS}.`,
          );
        }
        if (conector.idempotenciaObrigatoria !== true) {
          violacoes.push(`[MF] ${rotulo}: conector implementado exige idempotenciaObrigatoria.`);
        }
      }
    } else if (ferramenta.status === 'a_homologar' && conector !== null) {
      violacoes.push(`[MF] ${rotulo}: a_homologar não pode declarar conector.`);
    }
  }

  /* ---------- ME ---------- */
  const codigosEventos = eventos.map((evento) => evento.codigo);
  for (const repetido of duplicados(codigosEventos)) {
    violacoes.push(`[ME] código de evento duplicado: ${repetido}.`);
  }
  for (const evento of eventos) {
    const rotulo = evento.codigo || '<sem código>';
    if (!evento.codigo || !PADRAO_CODIGO_CAPACIDADE.test(evento.codigo)) {
      violacoes.push(`[ME] ${rotulo}: código deve casar ${PADRAO_CODIGO_CAPACIDADE}.`);
    }
    if (!evento.descricao || evento.descricao.trim() === '') {
      violacoes.push(`[ME] ${rotulo}: descrição obrigatória.`);
    }
    const produtorValido = evento.produtor === 'APLICOM_CORE'
      || evento.produtor === 'APLICOM_BASE'
      || codigosAppSet.has(evento.produtor);
    if (!produtorValido) {
      violacoes.push(`[ME] ${rotulo}: produtor inválido '${String(evento.produtor)}'.`);
    }
    if (!evento.contrato || evento.contrato.startsWith('/') || evento.contrato.includes('..')) {
      violacoes.push(`[ME] ${rotulo}: contrato deve ser caminho relativo à raiz.`);
    }
    if (!contem(ENTREGAS_EVENTO, evento.entrega)) {
      violacoes.push(`[ME] ${rotulo}: entrega inválida '${String(evento.entrega)}'.`);
    }
    if (!evento.tabela || !/^[a-z][a-z0-9_]*$/.test(evento.tabela)) {
      violacoes.push(`[ME] ${rotulo}: tabela inválida '${String(evento.tabela)}'.`);
    }
    if (!Array.isArray(evento.status) || evento.status.length === 0) {
      violacoes.push(`[ME] ${rotulo}: status do outbox obrigatório.`);
    } else {
      for (const repetido of duplicados(evento.status)) {
        violacoes.push(`[ME] ${rotulo}: status duplicado '${repetido}'.`);
      }
      for (const status of evento.status) {
        if (!status || !/^[a-z][a-z0-9_]*$/.test(status)) {
          violacoes.push(`[ME] ${rotulo}: status inválido '${String(status)}'.`);
        }
      }
    }
  }

  return violacoes;
}

/**
 * Confere que os catálogos públicos exportados pelo motor continuam derivados
 * exatamente dos manifestos correntes, sem capacidade de universo teste no
 * catálogo universal.
 */
export function validarDerivados(): string[] {
  const violacoes: string[] = [];
  const igual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

  const aplicativosEsperados = MANIFESTOS_APLICACOES.map((manifesto) => ({
    codigo: manifesto.codigo,
    nomeOficial: manifesto.nomeOficial,
    categoria: manifesto.categoria,
    repositorio: manifesto.repositorio,
  }));
  if (!igual(APLICATIVOS_OFICIAIS, aplicativosEsperados)) {
    violacoes.push('[DERIVADOS] APLICATIVOS_OFICIAIS diverge dos manifestos MA.');
  }
  if (!igual(DEPENDENCIAS_APLICATIVOS, DEPENDENCIAS_MANIFESTADAS)) {
    violacoes.push('[DERIVADOS] DEPENDENCIAS_APLICATIVOS diverge das dependências manifestadas.');
  }
  const aliasesEsperados = Object.fromEntries(
    MANIFESTOS_APLICACOES.flatMap((manifesto) =>
      (manifesto.aliases ?? []).map((alias) => [alias, manifesto.codigo] as const)),
  );
  if (!igual(ALIASES_APLICATIVOS, aliasesEsperados)) {
    violacoes.push('[DERIVADOS] ALIASES_APLICATIVOS diverge dos aliases MA.');
  }

  const manifestosPorCodigo = new Map(
    MANIFESTOS_APLICACOES.map((manifesto) => [manifesto.codigo, manifesto] as const),
  );
  const perfisEsperados = ORDEM_PERFIS.map((codigo) => {
    const manifesto = manifestosPorCodigo.get(codigo);
    if (!manifesto) return null;
    return {
      codigo: manifesto.codigo,
      publico: manifesto.publico,
      fatiasBase: manifesto.fatiasBase,
      particularidades: manifesto.particularidades,
      backendProprio: manifesto.backendProprio,
      bancoProprio: manifesto.bancoProprio,
      ...(manifesto.especialidades ? { especialidades: manifesto.especialidades } : {}),
    };
  });
  if (perfisEsperados.some((perfil) => perfil === null) || !igual(PERFIS_APLICATIVOS, perfisEsperados)) {
    violacoes.push('[DERIVADOS] PERFIS_APLICATIVOS diverge dos manifestos MA/ordem de perfis.');
  }

  const capacidadesEsperadas = derivarCapacidadesUniversais(MANIFESTOS_FERRAMENTAS);
  if (!igual(CAPACIDADES_UNIVERSAIS, capacidadesEsperadas)) {
    violacoes.push('[DERIVADOS] CAPACIDADES_UNIVERSAIS diverge dos manifestos MF universais.');
  }
  for (const ferramenta of MANIFESTOS_FERRAMENTAS) {
    if (ferramenta.universo !== 'teste') continue;
    if (CAPACIDADES_UNIVERSAIS.some((capacidade) => capacidade.codigo === ferramenta.codigo)) {
      violacoes.push(
        `[DERIVADOS] ferramenta de universo teste '${ferramenta.codigo}' entrou no catálogo universal.`,
      );
    }
  }
  if (MANIFESTOS_APLICACOES.some((manifesto) =>
    manifesto.codigo === 'APLICOM_AIDIA'
    || (manifesto.aliases ?? []).includes('APLICOM_AIDIA'))) {
    violacoes.push('[DERIVADOS] APLICOM_AIDIA é a 6ª Base e não pode constar como aplicação filha.');
  }

  return violacoes;
}
