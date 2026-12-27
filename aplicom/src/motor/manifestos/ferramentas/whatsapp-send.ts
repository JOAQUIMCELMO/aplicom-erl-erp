import type { ManifestoFerramenta } from '../tipos.js';

/** MF — whatsapp.send. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "whatsapp.send",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Mensageria para o APLICOM CONVENS; integração tipo Bolten exige documentação oficial e autorização ERL.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
