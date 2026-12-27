import type { ManifestoFerramenta } from '../tipos.js';

/** MF — tracking.query. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "tracking.query",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Consulta de rastreio externo; exige documentação oficial e autorização ERL.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
