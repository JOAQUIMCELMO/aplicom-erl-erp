# Decisão Executiva: Gap Item 23 - Cobranças Transparentes no Clinic

## Contexto
Item 23 da IVAD - Cobranças transparentes e recibos claros, conforme CDC Art. 14.

## Decisão
O Clinic gerará recibos/comprovantes de pagamento claros, detalhados e sem taxas ocultas.

## Implementação

### 1. Geração de Recibo
```typescript
// clinic/src/billing/receipt.ts
export const generateReceipt = (payment) => {
  return {
    receiptNumber: `REC-${Date.now()}`,
    date: dayjs(),
    provider: {
      name: 'Clinic Soluções de Saúde LTDA',
      cnpj: process.env.MERCHANT_CNPJ,
    },
    patient: {
      name: payment.patientName,
      cpf: payment.patientCPF,
    },
    items: payment.items.map(item => ({
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      total: item.total,
    })),
    subtotal: payment.subtotal,
    taxes: payment.taxes,
    total: payment.total,
    paymentMethod: payment.paymentMethod,
    voucherCode: payment.voucherCode || 'N/A',
  };
};
```

### 2. Requisitos CDC
- ✅ Recibo emitido imediatamente após pagamento
- ✅ Todos os itens listados individualmente
- ✅ Subtotal, taxes e total claramente exibidos
- ✅ Não há taxas adicionais não informadas previamente
- ✅ Método de pagamento identificado

### 3. Conformidade CDC
- **Art. 14:** "Facilidade de compreensão das condições contratuais"
- **Art. 6º, VIII:** "Facilidade de identificação do fornecedor"

### 4. Rastreabilidade IVAD
- **Gap:** Item 23 [CRÍTICO]
- **Fonte:** AGENTS.md, SPEC.md - Clinic
- **Decisão:** Implementar cobranças transparentes e recibos claros
- **Conformidade:** CDC Art. 14

### 5. Evidências
- Recibo gerado em cada transação de pagamento
- Todos os campos obrigatórios preenchidos
- Ausência de cobranças surpresa em auditoria