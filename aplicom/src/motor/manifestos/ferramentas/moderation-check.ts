import type { ManifestoFerramenta } from '../tipos.js';

/** MF — moderation.check. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "moderation.check",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Verificação de conteúdo pelo APLICOM ERLy; exige documentação oficial e autorização ERL.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
