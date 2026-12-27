import type { DependenciaAplicativo } from './tipos.js';

/**
 * Dependências declaradas entre aplicações (MA). Nenhum app importa código de
 * outro: a integração acontece por capacidade do Core ou por metadado na base.
 */
export const DEPENDENCIAS_MANIFESTADAS: readonly DependenciaAplicativo[] = [
    {
      "origem": "ERLPRESTO",
      "destino": "APLICOM_IAVENDAI",
      "tipo": "requisito",
      "via": "metadado",
      "descricao": "lote contábil para o ERP do mesmo tenant"
    },
    {
      "origem": "APLICOM_RCAFACIL",
      "destino": "ERLQUESTY",
      "tipo": "capacidade",
      "via": "core",
      "descricao": "pesquisa de satisfação pós-venda"
    },
    {
      "origem": "WEBNETSHOP",
      "destino": "ERLPAY",
      "tipo": "capacidade",
      "via": "core",
      "descricao": "cobrança e estorno no checkout"
    },
    {
      "origem": "WEBNETSHOP",
      "destino": "ERLOG",
      "tipo": "capacidade",
      "via": "core",
      "descricao": "cotação de frete e pedido de entrega"
    },
    {
      "origem": "ERLPRESTO",
      "destino": "ERLPAY",
      "tipo": "capacidade",
      "via": "core",
      "descricao": "reembolso aprovado"
    },
    {
      "origem": "APLICOM_IAVENDAI",
      "destino": "ERLPAY",
      "tipo": "capacidade",
      "via": "core",
      "descricao": "recebimentos conciliados"
    },
    {
      "origem": "APLICOM_OFICINA",
      "destino": "APLICOM_IAVENDAI",
      "tipo": "dominio",
      "via": "metadado",
      "descricao": "estoque de peças, centro de custo e faturamento"
    },
    {
      "origem": "ERLPAY",
      "destino": "WEBNETSHOP",
      "tipo": "dominio",
      "via": "metadado",
      "descricao": "pedido relacionado na conciliação"
    },
    {
      "origem": "ERLPAY",
      "destino": "APLICOM_IAVENDAI",
      "tipo": "dominio",
      "via": "metadado",
      "descricao": "conciliação contábil"
    },
    {
      "origem": "APLICOM_ERLY",
      "destino": "APLICOM_AIDIA",
      "tipo": "dominio",
      "via": "metadado",
      "descricao": "plano e cota da AIDIA como metadado que governa o consumo de IA"
    },
    {
      "origem": "APLICOM_CONVENS",
      "destino": "APLICOM_RCAFACIL",
      "tipo": "dominio",
      "via": "metadado",
      "descricao": "contatos do CRM ligados às oportunidades do representante"
    },
    {
      "origem": "APLICOM_CONVENS",
      "destino": "ERLPAY",
      "tipo": "capacidade",
      "via": "core",
      "descricao": "cobrança de pedidos da conversa"
    },
    {
      "origem": "WEBNETSHOP",
      "destino": "APLICOM_CONVENS",
      "tipo": "capacidade",
      "via": "core",
      "descricao": "atendimento e compra via conversa"
    }
  ] as const;
