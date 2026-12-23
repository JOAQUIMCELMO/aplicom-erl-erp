// entregas - Validação de capabilities com conformidade D17
// shipping.quote e tracking.query NÃO homologados - responsabilidade de transportadora

export const capabilities = {
  shipping: {
    quote: {
      homologado: false,
      descricao: 'Cotação por transportadora é responsabilidade do e-commerce/lojista. Omitido da implementação.',
    },
  },
  tracking: {
    query: {
      homologado: false,
      descricao: 'Rastreio externo via API do transportador. Status recebido como webhook/endpoint terceirizado. Omitido da implementação.',
    },
  },
};