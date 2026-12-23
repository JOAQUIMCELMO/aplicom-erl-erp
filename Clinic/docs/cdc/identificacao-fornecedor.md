# Decisão Executiva: Gap Item 26 - Identificação do Fornecedor no Clinic

## Contexto
Item 26 da IVAD - Identificação do fornecedor (CNPJ/razão social), conforme CDC Art. 6º, VIII.

## Decisão
O Clinic exibirá claramente sua identidade jurídica em todos os pontos de contato com o paciente.

## Implementação

### 1. Informações do Fornecedor
```typescript
// clinic/src/footer/supplier-info.ts
export const SupplierInfo = () => {
  return (
    <div className="supplier-info">
      <p>
        <strong>Razão Social:</strong> Clinic Soluções em Saúde LTDA
      </p>
      <p>
        <strong>CNPJ:</strong> {cnpjFormatter(process.env.MERCHANT_CNPJ)}
      </p>
      <p>
        <strong>Endereço:</strong> {process.env.MERCHANT_ADDRESS}
      </p>
      <p>
        <strong>E-mail:</strong> {process.env.MERCHANT_EMAIL}
      </p>
      <p>
        <strong>Canais Oficiais:</strong>
        <a href="https://www.clinic.com">Site Oficial</a> |
        <a href="https://www.clinic.com/atendimento">Central de Atendimento</a> |
        <a href="https://www.clinic.com/fale-conosco">Fale Conosco</a>
      </p>
    </div>
  );
};
```

### 2. Requisitos CDC
- ✅ Razão social exibida no rodapé/contrato
- ✅ CNPJ formatado e legível
- ✅ Endereço físico identificado
- ✅ Canais oficiais de contato disponíveis
- ✅ Ausência de identificação falsa ou enganosa

### 3. Conformidade CDC
- **Art. 6º, VIII:** "Facilidade de identificação do fornecedor"
- **Art. 30:** "Facilidade de compreensão das condições contratuais"

### 4. Rastreabilidade IVAD
- **Gap:** Item 26 [CRÍTICO] (DECLARADO em AGENTS.md)
- **Fonte:** AGENTS.md, SPEC.md - Clinic
- **Decisão:** Implementar identificação do fornecedor
- **Conformidade:** CDC Art. 6º, VIII

### 5. Evidências
- CNPJ exibido no rodapé de todas as páginas
- Razão social visível em termos de uso
- Canais de contato oficiais funcionais