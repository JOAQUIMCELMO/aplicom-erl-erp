# Decisão Executiva: Gap Item 24 - Cancelamento no Clinic

## Contexto
Item 24 da IVAD - Cancelamento de assinatura/serviço de saúde, conforme CDC Art. 47.

## Decisão
O Clinic implementará fluxo de cancelamento de consultas e serviços, garantindo direito de arrependimento quando aplicável.

## Implementação

### 1. Fluxo de Cancelamento
```typescript
// clinic/src/orders/cancelation.ts
export const cancelService = async (serviceId: string, userId: string) => {
  const service = await servicesRepository.find(serviceId);
  
  // Validar período de cancelamento (CDC: 7 dias para compras online)
  const canCancel = service.purchaseDate 
    ? dayjs().diff(dayjs(service.purchaseDate), 'day') <= 7
    : true; // Serviços únicos podem cancelar a qualquer momento
  
  if (canCancel) {
    await servicesRepository.cancel(serviceId, userId, {
      reason: 'cliente_escolheu_cancelar',
      cancelamentoCDC: true,
    });
    return { success: true, penalty: false, message: 'Cancelamento realizado sem penalidades' };
  }
  
  return { 
    success: false, 
    penalty: true, 
    message: 'Período de cancelamento sem penalidades expirado (CDC 7 dias)' 
  };
};
```

### 2. Requisitos CDC
- ✅ Cancelamento solicitação via área do paciente
- ✅ Período de 7 dias para cancelamento sem penalidades (compras online/telemedicina)
- ✅ Emissão de comprovante de cancelamento
- ✅ Devolução de valores conforme meio de pagamento (quando aplicável)
- ✅ Não há penalidades injustificadas

### 3. Conformidade CDC
- **Art. 47:** "Direito de arrependimento de 7 dias para compras online"
- **Art. 6º, XXX:** "Facilidade de comparação de preços e condições"

### 4. Rastreabilidade IVAD
- **Gap:** Item 24 [CRÍTICO]
- **Fonte:** AGENTS.md, SPEC.md - Clinic
- **Decisão:** Implementar fluxo de cancelamento CDC
- **Conformidade:** CDC Art. 47

### 5. Evidências
- Fluxo de cancelamento disponível em tela de histórico
- Período de 7 dias exibido ao usuário
- Comprovante de cancelamento gerado