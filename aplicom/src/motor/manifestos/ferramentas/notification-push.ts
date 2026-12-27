import type { ManifestoFerramenta } from '../tipos.js';

/** MF — notification.push. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "notification.push",
    "universo": "universal",
    "status": "a_homologar",
    "descricao": "Lembrete de prazo por notificação push; exige documentação oficial e autorização ERL.",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": null
  } as const;
