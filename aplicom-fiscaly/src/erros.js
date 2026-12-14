/**
 * Erro fiscal tipado. Nunca é lançado um erro genérico para violação de catálogo:
 * o consumidor precisa distinguir dado inválido de falha de programação.
 */
export class ErroFiscal extends Error {
  /**
   * @param {string} codigo
   * @param {string} mensagem
   * @param {Record<string, unknown>} [detalhes]
   */
  constructor(codigo, mensagem, detalhes = {}) {
    super(mensagem);
    this.name = 'ErroFiscal';
    this.codigo = codigo;
    this.detalhes = detalhes;
  }
}

/** Códigos de erro estáveis (contrato público). */
export const CODIGOS_DE_ERRO = Object.freeze({
  GRUPO_DESCONHECIDO: 'GRUPO_DESCONHECIDO',
  CAMPO_DESCONHECIDO: 'CAMPO_DESCONHECIDO',
  CAMPO_OBRIGATORIO: 'CAMPO_OBRIGATORIO',
  DOMINIO_DESCONHECIDO: 'DOMINIO_DESCONHECIDO',
  VALOR_INVALIDO: 'VALOR_INVALIDO',
  VALOR_NAO_TEXTO: 'VALOR_NAO_TEXTO',
  CASAS_DEMAIS: 'CASAS_DEMAIS',
  PERCENTUAL_FORA_DA_FAIXA: 'PERCENTUAL_FORA_DA_FAIXA',
  CATALOGO_INVALIDO: 'CATALOGO_INVALIDO'
});
