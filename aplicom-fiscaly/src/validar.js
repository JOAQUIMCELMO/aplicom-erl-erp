import { CODIGOS_DE_ERRO, ErroFiscal } from './erros.js';
import {
  carregarDominios,
  carregarGrupos,
  carregarNormalizacoes,
  carregarVersoes,
  obterCampo,
  obterDominio,
  obterGrupo
} from './carregar.js';
import {
  centavosDe,
  normalizarQuantidade,
  unidadesDePercentual
} from './decimal.js';

const TIPOS = Object.freeze(['codigo', 'texto', 'inteiro', 'quantidade', 'percentual', 'valor']);
const NIVEIS = Object.freeze(['item', 'cabecalho']);

/**
 * Domínios e tipos são dados; o validador é código. Nenhuma regra de negócio
 * de tenant entra aqui: só formato, faixa e pertinência ao domínio declarado.
 */

/**
 * @param {string} dominioId
 * @param {string} codigo
 * @returns {boolean}
 */
export function validarCodigo(dominioId, codigo) {
  if (typeof codigo !== 'string' || codigo.length === 0) {
    throw new ErroFiscal(CODIGOS_DE_ERRO.VALOR_INVALIDO, 'código deve ser string não vazia', { dominioId });
  }
  const dominio = obterDominio(dominioId);
  const encontrado = dominio.valores.some((item) => item.codigo === codigo);
  if (!encontrado) {
    throw new ErroFiscal(
      CODIGOS_DE_ERRO.VALOR_INVALIDO,
      `código fora do domínio ${dominioId}: ${codigo}`,
      { dominioId, codigo }
    );
  }
  return true;
}

/**
 * @param {string} dominioId
 * @param {string} codigo
 * @returns {string|null}
 */
export function rotuloDoCodigo(dominioId, codigo) {
  const dominio = obterDominio(dominioId);
  const item = dominio.valores.find((valor) => valor.codigo === codigo);
  return item ? item.rotulo : null;
}

/**
 * @param {string} dominioId
 * @param {string} rotulo
 * @returns {string|null}
 */
export function codigoDoRotulo(dominioId, rotulo) {
  const dominio = obterDominio(dominioId);
  const item = dominio.valores.find((valor) => valor.rotulo === rotulo);
  return item ? item.codigo : null;
}

/**
 * Valida um valor segundo o tipo do campo.
 * @param {string} tipo
 * @param {unknown} valor
 * @returns {unknown} valor normalizado (centavos/unidades em bigint quando aplicável)
 */
export function validarValor(tipo, valor) {
  switch (tipo) {
    case 'codigo':
      if (typeof valor !== 'string' || valor.trim().length === 0) {
        throw new ErroFiscal(CODIGOS_DE_ERRO.VALOR_INVALIDO, 'código deve ser string não vazia');
      }
      return valor.trim();
    case 'texto':
      if (typeof valor !== 'string') {
        throw new ErroFiscal(CODIGOS_DE_ERRO.VALOR_INVALIDO, 'texto deve ser string');
      }
      return valor;
    case 'inteiro': {
      if (typeof valor === 'string' && /^\d+$/.test(valor.trim())) {
        const numero = Number(valor.trim());
        if (Number.isSafeInteger(numero)) return numero;
      }
      if (typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0) return valor;
      throw new ErroFiscal(CODIGOS_DE_ERRO.VALOR_INVALIDO, 'inteiro deve ser dígitos não negativos', { valor });
    }
    case 'quantidade':
      return normalizarQuantidade(/** @type {string} */ (valor));
    case 'percentual':
      return unidadesDePercentual(/** @type {string} */ (valor));
    case 'valor':
      return centavosDe(/** @type {string} */ (valor));
    default:
      throw new ErroFiscal(CODIGOS_DE_ERRO.VALOR_INVALIDO, `tipo de campo desconhecido: ${tipo}`);
  }
}

/**
 * Valida um campo declarado de um grupo.
 * @param {string} grupoId
 * @param {string} nomeCampo
 * @param {unknown} valor
 * @returns {unknown}
 */
export function validarCampo(grupoId, nomeCampo, valor) {
  const campo = obterCampo(grupoId, nomeCampo);
  const normalizado = validarValor(campo.tipo, valor);
  if (campo.dominio) validarCodigo(campo.dominio, String(normalizado));
  return normalizado;
}

/**
 * Valida um conjunto de campos de um grupo. Fail-closed: campo não declarado
 * é erro, nunca ignorado.
 * @param {string} grupoId
 * @param {Record<string, unknown>} dados
 * @param {{exigirTodos?: boolean}} [opcoes]
 * @returns {{ok: boolean, erros: Array<{campo: string, codigo: string, mensagem: string}>}}
 */
export function validarGrupo(grupoId, dados, opcoes = {}) {
  const grupo = obterGrupo(grupoId);
  const declarados = new Set(grupo.campos.map((campo) => campo.nome));
  const erros = [];

  for (const chave of Object.keys(dados)) {
    if (!declarados.has(chave)) {
      erros.push({
        campo: chave,
        codigo: CODIGOS_DE_ERRO.CAMPO_DESCONHECIDO,
        mensagem: `campo não declarado em ${grupoId}: ${chave}`
      });
    }
  }

  for (const campo of grupo.campos) {
    const informado = Object.prototype.hasOwnProperty.call(dados, campo.nome);
    if (!informado) {
      if (opcoes.exigirTodos) {
        erros.push({
          campo: campo.nome,
          codigo: CODIGOS_DE_ERRO.CAMPO_OBRIGATORIO,
          mensagem: `campo obrigatório ausente em ${grupoId}: ${campo.nome}`
        });
      }
      continue;
    }
    try {
      validarCampo(grupoId, campo.nome, dados[campo.nome]);
    } catch (erro) {
      if (erro instanceof ErroFiscal) {
        erros.push({ campo: campo.nome, codigo: erro.codigo, mensagem: erro.message });
      } else {
        throw erro;
      }
    }
  }

  return { ok: erros.length === 0, erros };
}

/**
 * Valida a integridade estrutural do catálogo. Não valida valor fiscal:
 * isso exige fonte e versão, que o catálogo estrutural não possui.
 * @returns {{ok: boolean, erros: string[], resumo: Record<string, number>}}
 */
export function validarCatalogo() {
  const erros = [];
  const versoes = carregarVersoes();
  const grupos = carregarGrupos();
  const dominios = carregarDominios();
  const normalizacoes = carregarNormalizacoes();

  if (grupos.versao !== versoes.versao) {
    erros.push(`grupos.json declara versão ${grupos.versao}, mas versoes.json declara ${versoes.versao}`);
  }
  if (dominios.versao !== versoes.versao) {
    erros.push(`dominios.json declara versão ${dominios.versao}, mas versoes.json declara ${versoes.versao}`);
  }
  if (normalizacoes.versao !== versoes.versao) {
    erros.push(`normalizacoes.json declara versão ${normalizacoes.versao}, mas versoes.json declara ${versoes.versao}`);
  }

  const idsDeGrupo = new Set();
  const idsDeDominio = new Set();
  let totalDeCampos = 0;

  for (const dominio of dominios.dominios) {
    if (idsDeDominio.has(dominio.id)) erros.push(`domínio duplicado: ${dominio.id}`);
    idsDeDominio.add(dominio.id);
    if (!dominio.rotulo) erros.push(`domínio sem rótulo: ${dominio.id}`);
    if (!Array.isArray(dominio.valores) || dominio.valores.length === 0) {
      erros.push(`domínio sem valores: ${dominio.id}`);
      continue;
    }
    const codigos = new Set();
    for (const valor of dominio.valores) {
      if (!valor.codigo) erros.push(`domínio ${dominio.id} com código vazio`);
      if (codigos.has(valor.codigo)) erros.push(`domínio ${dominio.id} com código duplicado: ${valor.codigo}`);
      codigos.add(valor.codigo);
      if (!valor.rotulo) erros.push(`domínio ${dominio.id} com rótulo vazio em ${valor.codigo}`);
    }
  }

  for (const grupo of grupos.grupos) {
    if (idsDeGrupo.has(grupo.id)) erros.push(`grupo duplicado: ${grupo.id}`);
    idsDeGrupo.add(grupo.id);
    if (!grupo.rotulo) erros.push(`grupo sem rótulo: ${grupo.id}`);
    if (!NIVEIS.includes(grupo.nivel)) erros.push(`grupo ${grupo.id} com nível inválido: ${grupo.nivel}`);
    if (!Array.isArray(grupo.campos) || grupo.campos.length === 0) {
      erros.push(`grupo sem campos: ${grupo.id}`);
      continue;
    }
    const nomes = new Set();
    for (const campo of grupo.campos) {
      totalDeCampos += 1;
      if (!campo.nome) erros.push(`campo sem nome em ${grupo.id}`);
      if (nomes.has(campo.nome)) erros.push(`campo duplicado em ${grupo.id}: ${campo.nome}`);
      nomes.add(campo.nome);
      if (!campo.coluna || !/^[a-z][a-z0-9_]*$/.test(campo.coluna)) {
        erros.push(`campo ${grupo.id}.${campo.nome} com coluna inválida: ${campo.coluna}`);
      }
      if (!campo.rotulo) erros.push(`campo ${grupo.id}.${campo.nome} sem rótulo`);
      if (!TIPOS.includes(campo.tipo)) {
        erros.push(`campo ${grupo.id}.${campo.nome} com tipo inválido: ${campo.tipo}`);
      }
      if (campo.dominio && !idsDeDominio.has(campo.dominio)) {
        erros.push(`campo ${grupo.id}.${campo.nome} referencia domínio inexistente: ${campo.dominio}`);
      }
    }
  }

  for (const normalizacao of normalizacoes.normalizacoes) {
    if (normalizacao.de === normalizacao.para) {
      erros.push(`normalização sem efeito em ${normalizacao.grupo}: ${normalizacao.de}`);
    }
    try {
      obterCampo(normalizacao.grupo, normalizacao.para);
    } catch (erro) {
      if (erro instanceof ErroFiscal) {
        erros.push(`normalização aponta para campo inexistente: ${normalizacao.grupo}.${normalizacao.para}`);
      } else {
        throw erro;
      }
    }
  }

  return {
    ok: erros.length === 0,
    erros,
    resumo: {
      grupos: grupos.grupos.length,
      campos: totalDeCampos,
      dominios: dominios.dominios.length,
      normalizacoes: normalizacoes.normalizacoes.length
    }
  };
}
