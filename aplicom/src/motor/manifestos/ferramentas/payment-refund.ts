import type { ManifestoFerramenta } from '../tipos.js';

/** MF — payment.refund. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "payment.refund",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Estorno em gateway; exige documentação oficial e autorização ERL.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
