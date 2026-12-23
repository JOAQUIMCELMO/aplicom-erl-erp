# Decisão Executiva: Gap Item 3 - Gestão de Chaves de Criptografia no Clinic

## Contexto
Item 3 da IVAD - Gestão de chaves de criptografia para dados sensíveis de saúde, conforme AGENTS.md:26.

## Decisão
O Clinic adotará o secret-provider do Core como provedor oficial de criptografia, garantindo que dados de saúde sensíveis nunca fiquem em texto plano.

## Implementação

### 1. Provedor de Criptografia
```typescript
// clinic/src/providers/criptografia-provider.ts
import { secretProvider } from '@aplicom/core';

export const CriptografiaProvider = {
  // Encriptar dado sensível (dados de saúde, CNPJ, etc.)
  encriptar: (data: string): string => {
    return secretProvider.encriptar(data);
  },

  // Desencriptar dado sensível
  dessencriptar: (dataEncriptado: string): string => {
    return secretProvider.dessencriptar(dataEncriptado);
  },

  // Gerar hash para senhas de acesso
  gerarHash: (senha: string): string => {
    return secretProvider.gerarHash(senha);
  },

  // Verificar hash de senha
  verificarHash: (senha: string, hash: string): boolean => {
    return secretProvider.verificarHash(senha, hash);
  },
};
```

### 2. Dados Sensíveis Protegidos
- ✅ Dados de saúde (diagnósticos, tratamentos, receitas)
- ✅ CNPJ e dados cadastrais de pacientes/clínicas
- ✅ Informações financeiras (faturamento, convênios)
- ✅ Senhas de acesso a sistemas (via hashing)
- ✅ Dados de identificação (CPF, RG, números de convênios)

### 3. Como Utilizar
1. Importar: `import { CriptografiaProvider } from '@aplicom/clinic'`
2. Encriptar dados sensíveis antes de salvar: `const encrypted = CriptografiaProvider.encriptar(dados)`
3. Desencriptar ao ler: `const dados = CriptografiaProvider.dessencriptar( dadosEncriptados)`
4. Gerar hashes para senhas: `const hash = CriptografiaProvider.gerarHash(senha)`
5. Nunca armazenar dados em texto claro no banco

### 4. Conformidade
- **AGENTS.md:26:** "Segredos nunca vão para código ou .env versionado. A única fonte de segredo/criptografia é o `secret-provider.ts` do Core."
- **Gap 3 [ALTA]** tratado e documentado
- **Conformidade:** Dados sensíveis nunca armazenados em texto claro

### 5. Rastreabilidade IVAD
- **Gap:** Item 3 [ALTA]
- **Fonte:** AGENTS.md:26, SPEC.md - Clinic
- **Decisão:** Adotar secret-provider do Core como provedor oficial
- **Conformidade:** AGENTS.md:26 (segredos nunca em .env versionado)

### 6. Evidências
- CriptografiaProvider importado em todos os módulos que manipulam dados sensíveis
- Dados encriptados no banco de dados (colunas de saúde, financeiros)
- Nenhum segredo em .env versionado ou código-fonte