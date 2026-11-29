/**
 * P5 — paleta personalizada pré-declarada do RCAFácil.
 *
 * O id público é um alias homologado de um ambiente oficial do catálogo, com
 * três cores declaradas no config do Vision. Não há CSS dinâmico, tenant no
 * Vision nem estado fora do aplicativo.
 */
export const PALETA_PERSONALIZADA_RCAFACIL = {
  id: 'APC-CUSTOM-RCAFACIL-01',
  ambienteOficial: 'APC-COLOR-050',
  nome: 'Imperial — RCAFácil',
  cores: {
    principal: '#14243A',
    secundaria: '#E9E0CC',
    impacto: '#C69A35',
  },
} as const;

const OFICIAL = /^APC-COLOR-(00[1-9]|0[1-4][0-9]|050)$/;

export function ambienteVisualValido(valor: string | null): boolean {
  return valor === null
    || OFICIAL.test(valor)
    || valor === PALETA_PERSONALIZADA_RCAFACIL.id;
}
