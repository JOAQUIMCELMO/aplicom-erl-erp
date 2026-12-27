import type { ManifestoAplicacao } from '../tipos.js';

/** MA — ERLPay (ERLPAY). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "ERLPAY",
    "nomeOficial": "ERLPay",
    "categoria": "servicos_erl",
    "repositorio": "erlpay",
    "publico": "Empresas que organizam cobranças, assinaturas, reembolsos e conciliação",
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
        "nome": "Cobranças e idempotência",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Cobranças por pedido, chave determinística e nenhuma confirmação sem capacidade homologada."
      },
      {
        "nome": "Assinaturas e eventos",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Ciclos, pausa, cancelamento e renovação registrados como eventos internos."
      },
      {
        "nome": "Reembolsos e disputas",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Aprovação interna, limite de valor e prazo de contestação."
      },
      {
        "nome": "Conciliação e avisos",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Extratos confrontados com cobranças; avisos por email.send, a única capacidade executável."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "runtime": {
      "portaPadrao": 3003,
      "varPorta": "ERLPAY_PORT",
      "prefixoHttp": "/api/v1/erlpay",
      "databaseUrlVar": "ERLPAY_DATABASE_URL",
      "banco": "aplicom_erlpay",
      "role": "erlpay_app"
    }
  } as const;
