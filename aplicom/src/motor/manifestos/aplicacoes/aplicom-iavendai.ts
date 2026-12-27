import type { ManifestoAplicacao } from '../tipos.js';

/** MA — APLICOM IAVENDAI (APLICOM_IAVENDAI). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "APLICOM_IAVENDAI",
    "nomeOficial": "APLICOM IAVENDAI",
    "categoria": "gestao_empresarial",
    "repositorio": "iavendai",
    "publico": "Empresas que gerenciam contabilidade, inventário, fechamento e relatórios gerenciais",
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
        "nome": "Organização e plano de contas",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Empresas, filiais, centros de custo e contas hierárquicas com reclassificação histórica."
      },
      {
        "nome": "Lançamentos balanceados",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Débito igual a crédito na mesma transação, linhas append-only e estorno por lançamento compensatório."
      },
      {
        "nome": "Inventário e conciliação",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Movimentações com saldo não negativo e extratos registrados no backend; vínculo com ERLPay é metadado via Core."
      },
      {
        "nome": "Fechamento e relatórios",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Data de corte que bloqueia lançamento retroativo e relatórios derivados de lançamentos publicados."
      },
      {
        "nome": "Avisos e emissão fiscal",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Aviso de fechamento somente por email.send; fiscal.document_process e payment.charge ficam a homologar e são negados antes de validar corpo."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "runtime": {
      "portaPadrao": 3008,
      "varPorta": "IAVENDAI_PORT",
      "prefixoHttp": "/api/v1/iavendai",
      "databaseUrlVar": "IAVENDAI_DATABASE_URL",
      "banco": "aplicom_iavendai",
      "role": "iavendai_app"
    }
  } as const;
