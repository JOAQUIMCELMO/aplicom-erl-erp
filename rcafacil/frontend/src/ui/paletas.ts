/** P5 — alias homologado de paleta pré-declarada; sem CSS dinâmico. */
export const PALETA_PERSONALIZADA_RCAFACIL = {
  id: 'APC-CUSTOM-RCAFACIL-01',
  ambienteOficial: 'APC-COLOR-050',
  nome: 'Imperial — RCAFácil',
} as const;

export function ambienteParaCss(id: string): string {
  return id === PALETA_PERSONALIZADA_RCAFACIL.id
    ? PALETA_PERSONALIZADA_RCAFACIL.ambienteOficial
    : id;
}
