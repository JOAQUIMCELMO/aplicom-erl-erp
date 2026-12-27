import type { ManifestoAplicacao } from '../tipos.js';

/** MA — APLICOM ERLy (APLICOM_ERLY). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "APLICOM_ERLY",
    "nomeOficial": "APLICOM ERLy",
    "categoria": "inteligencia_artificial",
    "repositorio": "erly",
    "publico": "Pessoas que precisam conversar com o manual vivo do ecossistema",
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
        "nome": "Manual oficial determinístico",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Base local curada do ecossistema: resposta com fonte declarada e nenhuma invenção quando não há fundamento."
      },
      {
        "nome": "Conversas e retenção",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Sessões por usuário e tenant com histórico limitado pela política de retenção da conversa."
      },
      {
        "nome": "Templates versionados",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Prompts aprovados, com variáveis explícitas e proibição de texto que pareça segredo."
      },
      {
        "nome": "Contexto por tenant",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Documentos selecionados somente do tenant autenticado, com trilha de origem."
      },
      {
        "nome": "Avaliação e moderação local",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Nota, correção e motivo para revisão humana; bloqueio local de credencial e tentativa de injunção antes de exibir ou gravar."
      },
      {
        "nome": "Privacidade e relatórios",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Anonimização, exclusão e exportação conforme solicitação registrada; relatório apenas por email.send, com idempotência e rastro."
      },
      {
        "nome": "Espelho conversacional por aplicativo",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Cada aplicativo consome somente a fatia conversacional do ERLy como perfil/escopo configurado; não há cópia, fork ou importação de código entre apps."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "runtime": {
      "portaPadrao": 3012,
      "varPorta": "ERLY_PORT",
      "prefixoHttp": "/api/v1/erly",
      "databaseUrlVar": "ERLY_DATABASE_URL",
      "banco": "aplicom_erly",
      "role": "erly_app"
    }
  } as const;
