import type { ManifestoFerramenta } from '../tipos.js';

/** MF — vehicle.data_query. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "vehicle.data_query",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Consulta de placa, frota ou fornecedor para o APLICOM OFICINA; exige documentação oficial e autorização ERL.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
