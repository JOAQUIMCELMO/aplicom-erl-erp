export { DESIGN_VERSION } from './version.js';
export {
  designTokens, colors, spacing, typography, radius, elevation, motion, zIndex,
} from './design/tokens.js';
export { visual } from './design/visual.js';
export { cssTokensRaiz } from './design/css.js';
export { layout, breakpoints, shellRegions, densities } from './layout/grid.js';
export {
  REGRAS, obterRegra, regrasPorCategoria,
} from './design/regras.js';
export type {
  CategoriaRegra, Regra, Severidade, ParametroRegra,
} from './design/regras.js';
export {
  PADRAO_APLICOM_V1, PADROES, obterPadrao,
} from './design/padrao.js';
export type { Padrao } from './design/padrao.js';
export { normalizarValor, validarUso } from './design/validacao.js';
export type {
  UsoPadrao, Violacao, RelatorioConformidade,
} from './design/validacao.js';
export { medirAcessibilidadeCss } from './design/acessibilidade.js';
export type { AcessibilidadeCss } from './design/acessibilidade.js';
export {
  AMBIENTES, CATEGORIAS, COLOR_STUDIO_VERSION, CORES_PUBLICADAS,
  ambientesPorCategoria, obterAmbiente,
} from './design/cores/ambientes.js';
export type {
  AmbienteCromatico, CategoriaAmbiente, ModoAmbiente, ProporcaoCor,
} from './design/cores/ambientes.js';
export {
  BORDA_CLARA, BORDA_ESCURA, TEXTO_CLARO, TEXTO_CONTRASTE_CLARO,
  TEXTO_CONTRASTE_ESCURO, TEXTO_ESCURO, TEXTO_MUTADO_CLARO, TEXTO_MUTADO_ESCURO,
  contraste, contrasteTexto, corBorda, corFoco, corTexto, corTextoContraste,
  corTextoMuted, corTextoMutedSeguro, varianteEscura,
} from './design/cores/matematica.js';
export {
  CORES_COLOR_STUDIO, cssAmbientes, medirContrastesColorStudio, tokensAmbiente,
} from './design/cores/tokens.js';
export type {
  ParContraste, RelatorioContrastes, TokensAmbiente,
} from './design/cores/tokens.js';
export {
  PADRAO_ID_PERSONALIZADO, cssPaletaPersonalizada,
  tokensPersonalizados, validarIdPersonalizado, validarPaletaPersonalizada,
} from './design/cores/personalizadas.js';
export type {
  CoresPersonalizadas, ResultadoValidacaoPaleta,
} from './design/cores/personalizadas.js';
export { blocoCss, tokensDeCores } from './design/cores/comum.js';
export type { TokensPaleta } from './design/cores/comum.js';
