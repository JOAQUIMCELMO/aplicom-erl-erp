import type { ManifestoFerramenta } from '../tipos.js';

/** MF — payment.charge. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "payment.charge",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Cobrança em gateway; exige documentação oficial e autorização ERL.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
