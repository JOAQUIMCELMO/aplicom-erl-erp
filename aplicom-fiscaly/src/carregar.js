import { readFileSync } from 'node:fs';
import { CODIGOS_DE_ERRO, ErroFiscal } from './erros.js';

const RAIZ = new URL('../catalogo/', import.meta.url);
const cache = new Map();

/**
 * @param {any} valor
 * @returns {any}
 */
function congelar(valor) {
  if (valor && typeof valor === 'object' && !Object.isFrozen(valor)) {
    Object.freeze(valor);
    for (const item of Object.values(valor)) congelar(item);
  }
  return valor;
}

/**
 * @param {string} arquivo
 * @returns {any}
 */
function ler(arquivo) {
  if (cache.has(arquivo)) return cache.get(arquivo);
  let bruto;
  try {
    bruto = readFileSync(new URL(arquivo, RAIZ), 'utf8');
  } catch (erro) {
    throw new ErroFiscal(
      CODIGOS_DE_ERRO.CATALOGO_INVALIDO,
      `catálogo ausente: ${arquivo}`,
      { causa: String(erro) }
    );
  }
  let dados;
  try {
    dados = JSON.parse(bruto);
  } catch (erro) {
    throw new ErroFiscal(
      CODIGOS_DE_ERRO.CATALOGO_INVALIDO,
      `catálogo com JSON inválido: ${arquivo}`,
      { causa: String(erro) }
    );
  }
  cache.set(arquivo, congelar(dados));
  return cache.get(arquivo);
}

export function carregarGrupos() {
  return ler('grupos.json');
}

export function carregarDominios() {
  return ler('dominios.json');
}

export function carregarNormalizacoes() {
  return ler('normalizacoes.json');
}

export function carregarVersoes() {
  return ler('versoes.json');
}

/**
 * Lista os grupos declarados, na ordem do catálogo.
 * @returns {Array<{id: string, rotulo: string, nivel: string, campos: number}>}
 */
export function listarGrupos() {
  return carregarGrupos().grupos.map((grupo) => ({
    id: grupo.id,
    rotulo: grupo.rotulo,
    nivel: grupo.nivel,
    campos: grupo.campos.length
  }));
}

/**
 * @param {string} id
 * @returns {{id: string, rotulo: string, nivel: string, campos: Array<Record<string, any>>}}
 */
export function obterGrupo(id) {
  const grupo = carregarGrupos().grupos.find((item) => item.id === id);
  if (!grupo) {
    throw new ErroFiscal(CODIGOS_DE_ERRO.GRUPO_DESCONHECIDO, `grupo fiscal desconhecido: ${id}`, { id });
  }
  return grupo;
}

/**
 * @param {string} grupoId
 * @param {string} nome
 * @returns {Record<string, any>}
 */
export function obterCampo(grupoId, nome) {
  const grupo = obterGrupo(grupoId);
  const campo = grupo.campos.find((item) => item.nome === nome);
  if (!campo) {
    throw new ErroFiscal(
      CODIGOS_DE_ERRO.CAMPO_DESCONHECIDO,
      `campo desconhecido em ${grupoId}: ${nome}`,
      { grupo: grupoId, campo: nome }
    );
  }
  return campo;
}

/**
 * @param {string} id
 * @returns {{id: string, rotulo: string, valores: Array<{codigo: string, rotulo: string}>}}
 */
export function obterDominio(id) {
  const dominio = carregarDominios().dominios.find((item) => item.id === id);
  if (!dominio) {
    throw new ErroFiscal(CODIGOS_DE_ERRO.DOMINIO_DESCONHECIDO, `domínio fiscal desconhecido: ${id}`, { id });
  }
  return dominio;
}
