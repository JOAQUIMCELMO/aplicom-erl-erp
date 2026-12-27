import type { ManifestoFerramenta } from '../tipos.js';

/** MF de teste — email.version_probe (seed A08). */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "email.version_probe",
    "universo": "teste",
    "status": "implementada",
    "descricao": "Sonda determinística de versão do conector usada somente no seed de teste do Core (A08).",
    "documentacaoOficial": false,
    "autorizacaoErel": false,
    "conector": {
      "codigo": "demo_version_probe",
      "versao": "1.0.0",
      "operacao": "probe",
      "timeoutMs": 50,
      "tentativas": 2,
      "backoffMs": 100,
      "idempotenciaObrigatoria": true
    },
    "observacao": "Fora de CAPACIDADES_UNIVERSAIS; existe apenas no seed de teste do Core e nunca é publicado em produção."
  } as const;
