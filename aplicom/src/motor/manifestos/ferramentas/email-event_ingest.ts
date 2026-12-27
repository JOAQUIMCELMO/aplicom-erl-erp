import type { ManifestoFerramenta } from '../tipos.js';

/** MF — email.event_ingest. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "email.event_ingest",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Ingestão de eventos de abertura, clique e bounce; exige documentação oficial e autorização ERL.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
