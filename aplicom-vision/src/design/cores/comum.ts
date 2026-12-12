/** Base compartilhada entre ambientes oficiais e paletas personalizadas. */
import type { ModoAmbiente } from './ambientes.js';
import {
  contraste, corBorda, corFoco, corTextoContraste, corTextoMutedSeguro,
  varianteEscura, varianteForte,
} from './matematica.js';

/** Mesmo fundo publicado como --cm-info-soft em design/theme.css. */
export const INFO_SOFT_FUNDO = '#EEF4FF';

export interface TokensPaleta {
  modo: ModoAmbiente;
  principal: string;
  secundaria: string;
  impacto: string;
  impactoForte: string;
  texto: string;
  textoMuted: string;
  textoEmSecundaria: string;
  textoMutedEmSecundaria: string;
  textoEmImpacto: string;
  textoInfo: string;
  focoPrincipal: string;
  focoSecundaria: string;
  focoImpacto: string;
  focoInfo: string;
  borda: string;
  contrasteTexto: number;
}

/** Converte três cores homologadas em tokens de um modo. Sem estado ou estilo. */
export function tokensDeCores(
  principalHex: string,
  secundariaHex: string,
  impactoHex: string,
  modo: ModoAmbiente,
): TokensPaleta {
  const principal = modo === 'escuro' ? varianteEscura(principalHex) : principalHex;
  const secundaria = modo === 'escuro' ? varianteEscura(secundariaHex) : secundariaHex;
  const impacto = impactoHex;
  const texto = corTextoContraste(principal);

  return {
    modo,
    principal,
    secundaria,
    impacto,
    impactoForte: varianteForte(impacto, corTextoContraste(impacto)),
    texto,
    textoMuted: corTextoMutedSeguro(principal),
    textoEmSecundaria: corTextoContraste(secundaria),
    textoMutedEmSecundaria: corTextoMutedSeguro(secundaria),
    textoEmImpacto: corTextoContraste(impacto),
    textoInfo: corTextoContraste(INFO_SOFT_FUNDO),
    focoPrincipal: corFoco([principal]),
    focoSecundaria: corFoco([secundaria]),
    focoImpacto: corFoco([impacto]),
    focoInfo: corFoco([INFO_SOFT_FUNDO]),
    borda: corBorda(principal),
    contrasteTexto: contraste(principal, texto),
  };
}

/** Um bloco CSS publicado: só variáveis de ambiente, nunca tokens semânticos. */
export function blocoCss(ambienteId: string, tokens: TokensPaleta): string {
  return [
    `[data-apc-ambiente='${ambienteId}'][data-apc-modo='${tokens.modo}'] {`,
    `  --apc-principal: ${tokens.principal};`,
    `  --apc-secundaria: ${tokens.secundaria};`,
    `  --apc-impacto: ${tokens.impacto};`,
    `  --apc-texto-em-secundaria: ${tokens.textoEmSecundaria};`,
    `  --apc-texto-muted-em-secundaria: ${tokens.textoMutedEmSecundaria};`,
    `  --apc-texto-em-impacto: ${tokens.textoEmImpacto};`,
    `  --apc-texto-info: ${tokens.textoInfo};`,
    `  --apc-foco-principal: ${tokens.focoPrincipal};`,
    `  --apc-foco-secundaria: ${tokens.focoSecundaria};`,
    `  --apc-foco-impacto: ${tokens.focoImpacto};`,
    `  --apc-foco-info: ${tokens.focoInfo};`,
    '  --cm-surface: var(--apc-principal);',
    '  --cm-surface-muted: var(--apc-secundaria);',
    '  --cm-primary: var(--apc-impacto);',
    `  --cm-primary-strong: ${tokens.impactoForte};`,
    `  --cm-text: ${tokens.texto};`,
    `  --cm-text-muted: ${tokens.textoMuted};`,
    `  --cm-border: ${tokens.borda};`,
    '}',
  ].join('\n');
}
