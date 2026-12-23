// classixpay - Cobranças transparentes e recibos claros
// Conforme CDC Art. 14 - Facilidade de compreensão das condições contratuais

export const generateReceipt = (order) => {
  return {
    orderNumber: order.id,
    date: order.date,
    merchant: {
      name: process.env.MERCHANT_NAME || 'ClassixPay LTDA',
      cnpj: process.env.MERCHANT_CNPJ,
      endereco: process.env.MERCHANT_ADDRESS
    },
    items: order.items.map(item => ({
      name: item.productName,
      quantity: item.quantity,
      price: item.price
    })),
    subtotal: order.subtotal,
    taxes: order.taxes,
    total: order.total,
    paymentMethod: order.paymentMethod,
    voucherCode: order.voucherCode || 'N/A'
  };
};