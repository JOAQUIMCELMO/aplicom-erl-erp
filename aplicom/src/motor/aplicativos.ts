import { DEPENDENCIAS_MANIFESTADAS } from './manifestos/dependencias.js';
import { MANIFESTOS_APLICACOES } from './manifestos/aplicacoes/indice.js';
import type {
  AplicativoOficial,
  CategoriaAplicativo,
  DependenciaAplicativo,
  TipoDependencia,
} from './manifestos/tipos.js';

export type {
  AplicativoOficial,
  CategoriaAplicativo,
  DependenciaAplicativo,
  TipoDependencia,
};

/**
 * Classificação universal das aplicações oficiais. A base conhece os códigos,
 * nomes e relações funcionais, mas não importa backend nem frontend de app (D11).
 * A seta de dependência é sempre: aplicação filha → 6 Base (incluindo a AIDIA);
 * a AIDIA é a 6ª Base, de governança de IA, e não depende de aplicação filha.
 *
 * Catálogo derivado dos manifestos de aplicação (MA) em
 * `src/motor/manifestos/aplicacoes/`; o validador único de extensão confere a
 * equivalência com OpenAPI, seed, banco e repositório.
 */
export const APLICATIVOS_OFICIAIS: readonly AplicativoOficial[] = MANIFESTOS_APLICACOES.map(
  (manifesto) => ({
    codigo: manifesto.codigo,
    nomeOficial: manifesto.nomeOficial,
    categoria: manifesto.categoria,
    repositorio: manifesto.repositorio,
  }),
);

/**
 * Dependências app → app são classificadas como metadado. Nenhum aplicativo
 * importa código de outro: a integração acontece por capacidade do Core ou por
 * referência declarativa na base.
 */
export const DEPENDENCIAS_APLICATIVOS: readonly DependenciaAplicativo[] =
  DEPENDENCIAS_MANIFESTADAS;

/** Alias mantido apenas para registros e tokens emitidos antes do rename. */
export const ALIASES_APLICATIVOS: Readonly<Record<string, string>> = Object.fromEntries(
  MANIFESTOS_APLICACOES.flatMap((manifesto) =>
    (manifesto.aliases ?? []).map((alias) => [alias, manifesto.codigo] as const),
  ),
);

export function codigoCanonicoAplicativo(codigo: string): string {
  return ALIASES_APLICATIVOS[codigo] ?? codigo;
}

export function obterAplicativo(codigo: string): AplicativoOficial | undefined {
  const canonico = codigoCanonicoAplicativo(codigo);
  return APLICATIVOS_OFICIAIS.find((aplicativo) => aplicativo.codigo === canonico);
}

export function dependenciasDe(codigo: string): readonly DependenciaAplicativo[] {
  const canonico = codigoCanonicoAplicativo(codigo);
  return DEPENDENCIAS_APLICATIVOS.filter((dependencia) => dependencia.origem === canonico);
}

/** Qualquer dependência entre apps precisa passar pelo Core ou ser só metadado. */
export function dependenciaAuthorization(codigo: string): boolean {
  return dependenciasDe(codigo).every((dependencia) => dependencia.via === 'core' || dependencia.via === 'metadado');
}
