// classixpay - Cancelamento de assinatura/assinatura
// Conforme CDC Art. 47 - Direito de arrependimento

export const cancelOrder = async (orderId: string, userId: string) => {
  const order = await ordersRepository.find(orderId);
  
  // Validar período de cancelamento
  if (order.status === 'active' && order.purchaseDate) {
    const age = dayjs() - order.purchaseDate;
    
    // Período de 7 dias para cancelamento sem penalidades (CDC)
    if (age < dayjs().add(7, 'day')) {
      // Cancelamento sem penalidades
      await ordersRepository.cancel(orderId, userId, { reason: 'cliente_escolheu_cancelar' });
      return { success: true, penalty: false };
    }
    
    // Após 7 dias, pode haver penalidades
    return { success: false, penalty: true, message: 'Período de cancelamento sem penalidades expirado' };
  }
};