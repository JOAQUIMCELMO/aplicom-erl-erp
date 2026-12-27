import type { ManifestoFerramenta } from '../tipos.js';

/** MF — fiscal.document_process. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "fiscal.document_process",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Processamento de documento fiscal.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
