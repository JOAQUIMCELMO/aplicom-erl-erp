import type { ManifestoAplicacao } from '../tipos.js';

/** MA — ERLMail (ERLMAIL). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "ERLMAIL",
    "nomeOficial": "ERLMail",
    "categoria": "servicos_erl",
    "repositorio": "erlmail",
    "publico": "Empresas que arquivam e classificam e-mails de várias contas",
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
        "nome": "Contas conectadas",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Conta por tenant com dono e leitores; o segredo real fica no Core e o aplicativo guarda só o envelope cifrado."
      },
      {
        "nome": "Cópia fiel imutável",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Mensagem original e anexos guardados byte a byte, sem edição ou reenvio."
      },
      {
        "nome": "Etiqueta e classificação",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Etiqueta curta, origem social e responsável em camada editável; regras por fábrica/pessoa com fallback Diversos."
      },
      {
        "nome": "Sincronização homologada",
        "isolamento": "backend_do_aplicativo",
        "descricao": "email.inbox_sync está implementada no catálogo base; a execução no ambiente depende de publicação/configuração no Core/admin. Sem publicação efetiva, o Core nega (403) e o aplicativo não improvisa gate local."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "runtime": {
      "portaPadrao": 3002,
      "varPorta": "ERLMAIL_PORT",
      "prefixoHttp": "/api/v1/erlmail",
      "databaseUrlVar": "ERLMAIL_DATABASE_URL",
      "banco": "aplicom_erlmail",
      "role": "erlmail_app"
    }
  } as const;
