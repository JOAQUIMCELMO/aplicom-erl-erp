// classixpay - Política de reembolso 7 dias CDC
// Conforme CDC Art. 49 - Direito de arrependimento de 7 dias para compras online

export const refundPolicy = {
  // Período de reembolso conforme CDC
  windowDays: 7,
  
  // Condição de elegibilidade
  isEligible: (purchaseDate: Date) => {
    const now = dayjs();
    const age = now.diff(dayjs(purchaseDate), 'day');
    return age <= refundPolicy.windowDays;
  },
  
  // Processo de reembolso
  processRefund: async (orderId: string) => {
    // 1. Validar elegibilidade
    // 2. Solicitar estorno ao processador de pagamentos
    // 2. Emitir comprovante de reembolso
    // 3. Atualizar status do pedido
    return { success: true, refundId: 'ref_' + orderId };
  },
  
  // Informações ao consumidor
  getInfo: () => ({
    period: '7 dias corridos a partir da compra',
    conditions: 'Produto em estado original',
    process: 'Estorno no mesmo meio de pagamento'
  });
};