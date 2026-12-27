import type { ManifestoFerramenta } from '../tipos.js';

/** MF — embedding.create. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "embedding.create",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Geração de embedding; exige documentação oficial e autorização ERL.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
