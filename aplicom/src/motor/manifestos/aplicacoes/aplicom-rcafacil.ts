import type { ManifestoAplicacao } from '../tipos.js';

/** MA — APLICOM RCAFácil (APLICOM_RCAFACIL). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "APLICOM_RCAFACIL",
    "nomeOficial": "APLICOM RCAFácil",
    "categoria": "gestao_comercial",
    "repositorio": "rcafacil",
    "publico": "Representantes comerciais",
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
    "particularidades": [
      {
        "nome": "Representadas",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Empresas representadas pelo representante comercial."
      },
      {
        "nome": "Prepostos",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Pessoas que atuam em nome da representada."
      },
      {
        "nome": "Tabelas de comissão",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Tabelas, faixas e regras de cálculo da representação."
      },
      {
        "nome": "Funil e atividades",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Contatos, oportunidades, etapas e atividades."
      },
      {
        "nome": "Propostas, metas e comissões",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Domínio comercial do RCAFácil."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "aliases": [
      "APLICOM_RCA"
    ],
    "runtime": {
      "portaPadrao": 3001,
      "varPorta": "RCAFACIL_PORT",
      "prefixoHttp": "/api/v1/rcafacil",
      "databaseUrlVar": "RCAFACIL_DATABASE_URL",
      "banco": "aplicom_rca",
      "role": "rca_app"
    }
  } as const;
