# Decisão Executiva: Gap Item 3 - Criptografia no RCAFácil

## Contexto
Item 3 da IVAD - Gestão de chaves de criptografia para dados comerciais do RCAFácil, conforme AGENTS.md:26.

## Decisão
O RCAFácil adotará o secret-provider do Core como provedor oficial de criptografia, garantindo que dados comerciais sensíveis nunca fiquem em texto plano.

## Implementação

### 1. Provedor de Criptografia
```typescript
// rcafacil/src/providers/criptografia-provider.ts
import { secretProvider } from '@aplicom/core';

export const CriptografiaProvider = {
  // Encriptar dado sensível (dados comerciais, contatos, oportunidades)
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
- ✅ Dados de contatos (e-mail, telefone)
- ✅ Dados de oportunidades (valor, estágio, responsável)
- ✅ Dados de comissões (valores, cálculos)
- ✅ Senhas de acesso a sistemas (via hashing)
- ✅ Informações financeiras internas

### 3. Como Utilizar
1. Importar: `import { CriptografiaProvider } from '@aplicom/rcafacil'`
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
- **Fonte:** AGENTS.md:26, SPEC.md - RCAFácil
- **Decisão:** Adotar secret-provider do Core como provedor oficial
- **Conformidade:** AGENTS.md:26 (segredos nunca em .env versionado)

### 6. Evidências
- CriptografiaProvider importado em módulos que manipulam dados sensíveis
- Dados encriptados no banco de dados (contatos, oportunidades, valores)
- Nenhum segredo em .env versionado ou código-fonte