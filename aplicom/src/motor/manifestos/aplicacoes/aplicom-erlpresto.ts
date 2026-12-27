import type { ManifestoAplicacao } from '../tipos.js';

/** MA — ERLPresto (ERLPRESTO). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "ERLPRESTO",
    "nomeOficial": "ERLPresto",
    "categoria": "servicos_erl",
    "repositorio": "erlpresto",
    "publico": "Empresas que controlam despesas, alçadas, adiantamentos e reembolsos",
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
        "nome": "Solicitações e política",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Despesa por tenant com valor, categoria, centro de custo e validação de limites."
      },
      {
        "nome": "Alçadas de aprovação",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Hierarquia por valor com aprovador, data e parecer registrados no backend."
      },
      {
        "nome": "Documento e reembolso",
        "isolamento": "backend_do_aplicativo",
        "descricao": "fiscal.document_process e payment.refund ficam a homologar; somente email.send é executado."
      },
      {
        "nome": "Adiantamentos e fechamento",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Saldo por colaborador, prestação de contas e bloqueio retroativo após a data de corte."
      },
      {
        "nome": "Exportação contábil",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Lote contábil para o ERP do mesmo tenant declarado como metadado/capacidade via Core."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "runtime": {
      "portaPadrao": 3006,
      "varPorta": "ERLPRESTO_PORT",
      "prefixoHttp": "/api/v1/erlpresto",
      "databaseUrlVar": "ERLPRESTO_DATABASE_URL",
      "banco": "aplicom_erlpresto",
      "role": "erlpresto_app"
    }
  } as const;
