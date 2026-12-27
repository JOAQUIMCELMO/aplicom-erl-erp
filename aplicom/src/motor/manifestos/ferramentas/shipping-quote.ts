import type { ManifestoFerramenta } from '../tipos.js';

/** MF — shipping.quote. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "shipping.quote",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Cotação de frete com transportadora; exige documentação oficial e autorização ERL.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
