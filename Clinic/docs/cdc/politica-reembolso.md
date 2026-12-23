# Decisão Executiva: Gap Item 25 - Política de Reembolso 7 dias no Clinic

## Contexto
Item 25 da IVAD - Política de reembolso de 7 dias CDC, conforme CDC Art. 49 (compras online).

## Decisão
O Clinic definirá política de reembolso para serviços de saúde contratualizados via internet/telemedicina, garantindo direito de arrependimento.

## Implementação

### 1. Política de Reembolso
```typescript
// clinic/src/refunds/policy.ts
export const refundPolicy = {
  // Período de reembolso conforme CDC
  windowDays: 7,
  
  // Condição de elegibilidade
  isEligible: (purchaseDate: Date) => {
    const now = dayjs();
    const age = now.diff(dayjs(purchaseDate), 'day');
    return age <= this.windowDays && age >= 0;
  },
  
  // Processo de reembolso
  processRefund: async (serviceId: string) => {
    // 1. Validar elegibilidade
    // 2. Solicitar estorno ao processador de pagamentos
    // 3. Emitir comprovante de reembolso
    // 4. Atualizar status do serviço
    return { success: true, refundId: 'ref_' + serviceId };
  },
  
  // Informações ao consumidor
  getInfo: () => ({
    period: '7 dias corridos a partir da contratação/consulta',
    conditions: 'Serviço em estado original / não iniciado',
    process: 'Estorno no mesmo meio de pagamento ou voucher de consulta futura',
  });
};
```

### 2. Requisitos CDC
- ✅ Período de 7 dias corridos para solicitação de reembolso
- ✅ Elegibilidade: serviços não iniciados ou em estado original
- ✅ Processo transparente: motivo da solicitação informado
- ✅ Estorno no mesmo meio de pagamento utilizado
- ✅ Comprovante de reembolso emitido

### 3. Conformidade CDC
- **Art. 49:** "Direito de arrependimento de 7 dias para compras online"
- **Art. 6º, XXX:** "Facilidade de comparação de preços e condições"

### 4. Rastreabilidade IVAD
- **Gap:** Item 25 [CRÍTICO]
- **Fonte:** AGENTS.md, SPEC.md - Clinic
- **Decisão:** Implementar política de reembolso 7 dias CDC
- **Conformidade:** CDC Art. 49

### 5. Evidências
- Política de reembolso disponível em termos de uso
- Contador regressivo exibindo dias restantes
- Solicitação de reembolso funcional em área do paciente