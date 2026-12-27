import type { ManifestoFerramenta } from '../tipos.js';

/** MF — email.inbox_sync. */
export const manifestoFerramenta: ManifestoFerramenta = {
    "codigo": "email.inbox_sync",
    "universo": "universal",
    "status": "implementada",
    "descricao": "Leitura e sincronização de mensagens para arquivamento via conector imap_readonly, homologada pela ERL.",
    "documentacaoOficial": true,
    "autorizacaoErel": true,
    "conector": {
      "codigo": "imap_readonly",
      "versao": "1.0.0",
      "operacao": "read_inbox",
      "timeoutMs": 15000,
      "tentativas": 1,
      "backoffMs": 0,
      "idempotenciaObrigatoria": true
    }
  } as const;
