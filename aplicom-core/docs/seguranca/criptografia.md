# Decisão Executiva: Gap Item 3 - Criptografia em aplicom-core

## Contexto
Item 3 da IVAD - Gestão de chaves de criptografia para dados sensíveis do núcleo do Aplicom, conforme AGENTS.md:26.

## Decisão
Aplicar `secret-provider.ts` do Core como provedor oficial de criptografia, garantindo que dados sensíveis nunca fiquem em texto plano.

## Implementação

### 1. Provedor de Criptografia
```typescript
// aplicom-core/src/providers/criptografia-provider.ts
import { secretProvider } from '@applicom/core';

export const CriptografiaProvider = {
  // Encriptar dado sensível
  encriptar: (data: string): string => {
    return secretProvider.encriptar(data);
  },

  // Desencriptar dado sensível
  dessencriptar: (dataEncriptado: string): string => {
    return secretProvider.dessencriptar(dataEncriptado);
  },

  // Gerar hash para senhas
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
- ✅ Dados de identidade (usuários, roles)
- ✅ Dados de configuração do sistema
- ✅ Tokens e segredos de autenticação
- ✅ Dados de auditoria

### 3. Conformidade
- **AGENTS.md:26:** "Segredos nunca vão para código ou .env versionado. A única fonte de segredo/criptografia é o `secret-provider.ts` do Core."
- **Gap 3 [ALTA]** tratado e documentado
- **Conformidade:** Dados sensíveis nunca armazenados em texto claro

### 4. Rastreabilidade IVAD
- **Gap:** Item 3 [ALTA]
- **Fonte:** AGENTS.md:26, SPEC.md - aplicom-core
- **Decisão:** Adotar secret-provider do Core como provedor oficial
- **Conformidade:** AGENTS.md:26 (segredos nunca em .env versionado)