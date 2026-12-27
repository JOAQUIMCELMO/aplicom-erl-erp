import type { ManifestoAplicacao } from '../tipos.js';

/** MA — APLICOM OFICINA (APLICOM_OFICINA). Metadado declarativo; sem regra de domínio ou segredo. */
export const manifestoAplicacao: ManifestoAplicacao = {
    "codigo": "APLICOM_OFICINA",
    "nomeOficial": "APLICOM OFICINA",
    "categoria": "gestao_especializada",
    "repositorio": "oficina",
    "publico": "Oficinas que gerenciam veículos, ordens de serviço, peças e agendamentos",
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
        "nome": "Placa canônica e histórico",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Validação local LLLNLNN, conversão determinística 0→A…9→J e vigência por placa; vehicle.data_query fica a homologar."
      },
      {
        "nome": "Ordens de serviço e orçamento",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Diagnóstico, itens, aprovação registrada do cliente e status de execução no backend da oficina."
      },
      {
        "nome": "Agenda e boxes",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Reserva por equipe e box sem sobreposição de horário, com conflito explícito por tenant."
      },
      {
        "nome": "Estoque e inspeções",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Baixa atômica de peças sem saldo negativo e checklist com referências de foto fora do navegador."
      },
      {
        "nome": "Avisos e faturamento",
        "isolamento": "backend_do_aplicativo",
        "descricao": "Aviso de OS pronta somente por email.send; fiscal.document_process fica a homologar e o vínculo contábil com IAVENDAI é metadado via Core."
      }
    ],
    "backendProprio": true,
    "bancoProprio": true,
    "runtime": {
      "portaPadrao": 3007,
      "varPorta": "OFICINA_PORT",
      "prefixoHttp": "/api/v1/oficina",
      "databaseUrlVar": "OFICINA_DATABASE_URL",
      "banco": "aplicom_oficina",
      "role": "oficina_app"
    }
  } as const;
