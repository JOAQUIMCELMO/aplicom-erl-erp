import type { ManifestoAplicacao } from '../tipos.js';

/** MA — APLICOM CONVENS (APLICOM_CONVENS). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "APLICOM_CONVENS",
    "nomeOficial": "APLICOM CONVENS",
    "categoria": "relacionamento_cliente",
    "repositorio": "convens",
    "publico": "Clientes e empresas compradoras via WhatsApp",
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
        "nome": "Contatos e empresas compradoras",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Cadastro do público do CRM por tenant, com vínculo declarativo a oportunidades do RCAFácil."
      },
      {
        "nome": "Conversas e atendimento",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Histórico, operadores, tags e roteamento; whatsapp.send fica a homologar e nunca é chamado."
      },
      {
        "nome": "Catálogo conversacional",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Produtos e preços usados na conversa, com disponibilidade do próprio app."
      },
      {
        "nome": "Pedidos via conversa",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Conversão da conversa em pedido pendente; cobrança depende de capacidade homologada no Core."
      },
      {
        "nome": "Consentimento e anonimização",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Registro de consentimento e anonimização por tenant, conforme LGPD."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "runtime": {
      "portaPadrao": 3004,
      "varPorta": "CONVENS_PORT",
      "prefixoHttp": "/api/v1/convens",
      "databaseUrlVar": "CONVENS_DATABASE_URL",
      "banco": "aplicom_convens",
      "role": "convens_app"
    }
  } as const;
