import type { ManifestoFerramenta } from '../tipos.js';

/** MF — email.send. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "email.send",
    "universo": "universal",
    "status": "implementada",
    "descricao": "Envio de e-mail pelo conector demo determinístico (echo).",
    "documentacaoOficial": true,
    "autorizacaoErel": true,
    "conector": {
      "codigo": "demo_echo",
      "versao": "1.0.0",
      "operacao": "echo",
      "timeoutMs": 2000,
      "tentativas": 2,
      "backoffMs": 100,
      "idempotenciaObrigatoria": true
    }
  } as const;
