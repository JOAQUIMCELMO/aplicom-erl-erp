import type { ManifestoAplicacao } from '../tipos.js';

/** MA — ERLog (ERLOG). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "ERLOG",
    "nomeOficial": "ERLog",
    "categoria": "logistica",
    "repositorio": "erlog",
    "publico": "Empresas que operam entregas, rotas e rastreio",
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
        "nome": "Cobertura e frota",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Zonas por CEP, opções locais de entrega, veículos e entregadores por tenant."
      },
      {
        "nome": "Pedidos idempotentes",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Pedido único por chave de idempotência com referência opaca a pedidos de outros apps."
      },
      {
        "nome": "Rotas e atribuição",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Paradas ordenadas e atribuição de veículo e entregador sem sobreposição sob bloqueio de linha."
      },
      {
        "nome": "Checkpoints e comprovante",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Eventos append-only, transições de status e comprovante com metadado no backend; rastreio externo fica a homologar."
      },
      {
        "nome": "Avisos e rastreio",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Saída e conclusão somente por email.send; shipping.quote e tracking.query ficam a homologar e são negados antes de validar corpo."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "runtime": {
      "portaPadrao": 3010,
      "varPorta": "ERLOG_PORT",
      "prefixoHttp": "/api/v1/erlog",
      "databaseUrlVar": "ERLOG_DATABASE_URL",
      "banco": "aplicom_erlog",
      "role": "erlog_app"
    }
  } as const;
