export type TipoCampo = 'codigo' | 'texto' | 'inteiro' | 'quantidade' | 'percentual' | 'valor';
export type NivelGrupo = 'item' | 'cabecalho';

export interface Campo {
  nome: string;
  coluna: string;
  rotulo: string;
  tipo: TipoCampo;
  dominio?: string;
}

export interface Grupo {
  id: string;
  rotulo: string;
  nivel: NivelGrupo;
  campos: Campo[];
}

export interface ValorDominio {
  codigo: string;
  rotulo: string;
}

export interface Dominio {
  id: string;
  rotulo: string;
  valores: ValorDominio[];
}

export interface Normalizacao {
  grupo: string;
  de: string;
  para: string;
  motivo: string;
}

export interface Versao {
  id: string;
  rotulo: string;
  status: string;
  homologado: boolean;
  vigencia: string | null;
  fonte: string | null;
  entrega: string[];
  foraDaEntrega: string[];
}

export interface ErroDeCampo {
  campo: string;
  codigo: string;
  mensagem: string;
}

export declare class ErroFiscal extends Error {
  readonly codigo: string;
  readonly detalhes: Record<string, unknown>;
  constructor(codigo: string, mensagem: string, detalhes?: Record<string, unknown>);
}

export declare const CODIGOS_DE_ERRO: Readonly<Record<string, string>>;

export declare function centavosDe(valor: string): bigint;
export declare function formatarCentavos(centavos: bigint): string;
export declare function somarValores(valores: string[]): string;
export declare function unidadesDePercentual(percentual: string): bigint;
export declare function aplicarPercentual(centavosOuValor: bigint | string, percentual: string): string;
export declare function normalizarQuantidade(quantidade: string): string;
export declare function dividirArredondando(numerador: bigint, denominador: bigint): bigint;

export declare function carregarGrupos(): { schema: number; versao: string; homologado: boolean; grupos: Grupo[] };
export declare function carregarDominios(): { schema: number; versao: string; homologado: boolean; dominios: Dominio[] };
export declare function carregarNormalizacoes(): { schema: number; versao: string; normalizacoes: Normalizacao[] };
export declare function carregarVersoes(): {
  schema: number;
  versao: string;
  atualizadoEm: string;
  origem: string;
  homologado: boolean;
  observacao: string;
  versoes: Versao[];
};
export declare function listarGrupos(): Array<{ id: string; rotulo: string; nivel: NivelGrupo; campos: number }>;
export declare function obterGrupo(id: string): Grupo;
export declare function obterCampo(grupoId: string, nome: string): Campo;
export declare function obterDominio(id: string): Dominio;

export declare function validarCodigo(dominioId: string, codigo: string): true;
export declare function rotuloDoCodigo(dominioId: string, codigo: string): string | null;
export declare function codigoDoRotulo(dominioId: string, rotulo: string): string | null;
export declare function validarValor(tipo: TipoCampo, valor: unknown): unknown;
export declare function validarCampo(grupoId: string, nomeCampo: string, valor: unknown): unknown;
export declare function validarGrupo(
  grupoId: string,
  dados: Record<string, unknown>,
  opcoes?: { exigirTodos?: boolean }
): { ok: boolean; erros: ErroDeCampo[] };
export declare function validarCatalogo(): {
  ok: boolean;
  erros: string[];
  resumo: { grupos: number; campos: number; dominios: number; normalizacoes: number };
};
