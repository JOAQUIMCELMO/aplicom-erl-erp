import type { ManifestoAplicacao } from '../tipos.js';

/** MA — APLICOM CLINIC (APLICOM_CLINIC). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "APLICOM_CLINIC",
    "nomeOficial": "APLICOM CLINIC",
    "categoria": "saude",
    "repositorio": "Clinic",
    "publico": "Médicos individuais, clínicas, redes de clínicas e hospitais",
    "fatiasBase": [
      "identidade",
      "tenant",
      "politica",
      "execucao",
      "capacidades",
      "auditoria",
      "catalogo_aplicativos",
      "regras_universais"
    ],
    "particularidades": [],
    "backendProprio": true,
    "bancoProprio": true,
    "especialidades": [
      "clinica_geral",
      "pediatria",
      "cardiology",
      "ortopedics",
      "dermatology",
      "ginecologia",
      "urologia",
      "neurology",
      "oncology",
      "oftalmologia",
      "otorrinolaringologia",
      "radiologia",
      "geriatria",
      "medicina_do_trabalho",
      "medicina_preventiva"
    ],
    "runtime": {
      "portaPadrao": 3013,
      "varPorta": "CLINIC_PORT",
      "prefixoHttp": "/api/v1/clinic",
      "databaseUrlVar": "CLINIC_DATABASE_URL",
      "banco": "aplicom_clinic",
      "role": "clinic_app"
    }
  } as const;
