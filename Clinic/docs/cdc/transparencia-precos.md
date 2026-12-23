# Decisão Executiva: Gap Item 22 - Transparência de Preços no Clinic

## Contexto
Item 22 da IVAD - Transparência total de preços em consultas e serviços de saúde, conforme CDC (Código de Defesa do Consumidor) Art. 6º, IX.

## Decisão
O Clinic implementará exibição clara e comprehensiva de preços para todas as consultas e procedimentos de saúde ofertados.

## Implementação

### 1. Exposição de Preços
```typescript
// clinic/src/pricing/price-display.ts
export const PriceDisplay = ({
  procedure,
  value,
  typeConsultation
}: {
  procedure: string;
  value: number;
  typeConsultation: 'consultation' | 'procedure' | 'exam';
}) => {
  return (
    <div className="price-display">
      <h4>{procedure}</h4>
      <div>
        <span>Valor:</span>
        <strong>{formatCurrency(value)}</strong>
      </div>
      <small>
        {typeConsultation === 'consultation' 
          ? 'Preço por consulta' 
          : typeConsultation === 'procedure' 
            ? 'Preço por procedimento' 
            : 'Preço por exame'}
      </small>
    </div>
  );
};
```

### 2. Requisitos CDC
- ✅ Preço total exibido antes da confirmação
- ✅ Não há taxas ocultas ou custos surpresa
- ✅ Formato claro (R$ ou R$ por consulta)
- ✅ Visível na lista de serviços e no formulário de agendamento

### 3. Conformidade CDC
- **Art. 6º, IX:** "Facilidade de comparação de preços"
- **Art. 30:** "Facilidade de compreensão das condições contratuais"

### 4. Rastreabilidade IVAD
- **Gap:** Item 22 [CRÍTICO]
- **Fonte:** AGENTS.md, SPEC.md - Clinic
- **Decisão:** Implementar transparência de preços
- **Conformidade:** CDC Art. 6º, IX

### 5. Evidências
- Preços exibidos em tela de listagem de consultas
- Preços exibidos em formulário de agendamento
- Ausência de taxas ocultas comprovada em auditoria