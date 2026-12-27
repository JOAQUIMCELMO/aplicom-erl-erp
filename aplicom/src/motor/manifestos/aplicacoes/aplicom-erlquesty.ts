import type { ManifestoAplicacao } from '../tipos.js';

/** MA — ERLQuesty (ERLQUESTY). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "ERLQUESTY",
    "nomeOficial": "ERLQuesty",
    "categoria": "servicos_erl",
    "repositorio": "erlquesty",
    "publico": "Equipes que aplicam pesquisas, formulários e relatórios agregados",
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
        "nome": "Formulários versionados",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Perguntas, tipos, validações e lógica condicional com versão a cada publicação."
      },
      {
        "nome": "Distribuição e convites",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Links por tenant e convites por email.send; survey.create e notification.push ficam a homologar."
      },
      {
        "nome": "Respostas e anonimato",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Submissão única por participante, sem expor identidade em pesquisas anônimas."
      },
      {
        "nome": "Prazos e relatórios",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Encerramento automático e agregação com mínimo amostral para evitar reidentificação."
      },
      {
        "nome": "Consentimento e LGPD",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Registro de consentimento, anonimização e exclusão conforme política do tenant."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "runtime": {
      "portaPadrao": 3005,
      "varPorta": "ERLQUESTY_PORT",
      "prefixoHttp": "/api/v1/erlquesty",
      "databaseUrlVar": "ERLQUESTY_DATABASE_URL",
      "banco": "aplicom_erlquesty",
      "role": "erlquesty_app"
    }
  } as const;
