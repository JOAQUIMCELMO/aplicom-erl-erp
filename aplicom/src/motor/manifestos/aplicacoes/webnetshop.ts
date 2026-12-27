import type { ManifestoAplicacao } from '../tipos.js';

/** MA — WEBNETSHOP (WEBNETSHOP). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "WEBNETSHOP",
    "nomeOficial": "WEBNETSHOP",
    "categoria": "comercio_eletronico",
    "repositorio": "webnetshop",
    "publico": "Lojas que operam vitrine, carrinho, pedidos e devoluções",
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
        "nome": "Catálogo e carrinho",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Produtos publicados, variantes, preços vigentes e carrinho por sessão com recálculo no checkout."
      },
      {
        "nome": "Checkout idempotente",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Pedido único por chave de idempotência, preço travado e baixa atômica de estoque sem saldo negativo."
      },
      {
        "nome": "Frete local e devoluções",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Opções de entrega cadastradas pelo tenant e devoluções com aprovação interna; cotação externa fica a homologar."
      },
      {
        "nome": "Pedidos e relatórios",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Pedido nasce pendente de pagamento, cancelamento devolve estoque e vendas são agregadas por período, produto e canal."
      },
      {
        "nome": "Avisos e cobrança",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Confirmação somente por email.send; payment.charge, payment.refund e shipping.quote ficam a homologar e são negados antes de validar corpo."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "runtime": {
      "portaPadrao": 3009,
      "varPorta": "WEBNETSHOP_PORT",
      "prefixoHttp": "/api/v1/webnetshop",
      "databaseUrlVar": "WEBNETSHOP_DATABASE_URL",
      "banco": "aplicom_webnetshop",
      "role": "webnetshop_app"
    }
  } as const;
