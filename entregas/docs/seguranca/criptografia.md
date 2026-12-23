# Decisão Executiva: Gap Item 3 - Criptografia no Entregas

## Contexto
Item 3 da IVAD - Gestão de chaves de criptografia e limpeza de .env.example, conforme AGENTS.md:26.

## Decisão
O Entregas higienizará o .env.example (removerá quaisquer valores de segredo) e adotará o secret-provider do Core como provedor oficial de criptografia.

## Implementação

### 1. Higienização do .env.example

#### Antes (antigo .env.example - problema):
```env
# .env.example (PROIBIDO - tinha valores reais)
DB_HOST=localhost
DB_PASSWORD=minhasenha123
JWT_SECRET=minhasupersecreto
API_KEY_TRANSPORTADOR=minha_chave_api
```

#### Depois (novo .env.example - higienizado):
```env
# .env.example (CONFORMIDADE - somente nomes de variáveis)
DB_HOST=
DB_PASSWORD=<!--_SENHA_AQUI_-->
JWT_SECRET=<!--_SEGREDO_AQUI_-->
API_KEY_TRANSPORTADOR=<!--_CHAVE_AQUI_-->
```

### 2. Provedor de Criptografia
```typescript
// entregas/src/providers/criptografia-provider.ts
import { secretProvider } from '@aplicom/core';

export const CriptografiaProvider = {
  // Encriptar dado sensível (dados de entrega, coordenadas, contatos)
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

### 3. Como Utilizar
1. Importar: `import { CriptografiaProvider } from '@aplicom/entregas'`
2. Encriptar dados sensíveis antes de salvar: `const encrypted = CriptografiaProvider.encriptar(dados)`
3. Desencriptar ao ler: `const dados = CriptografiaProvider.dessencriptar( dadosEncriptados)`
4. Gerar hashes para senhas: `const hash = CriptografiaProvider.gerarHash(senha)`
5. Nunca armazenar dados em texto claro no banco

### 4. Conformidade
- **AGENTS.md:26:** "Segredos nunca vão para código ou .env versionado. A única fonte de segredo/criptografia é o `secret-provider.ts` do Core."
- **Gap 3 [ALTA]** tratado e documentado
- **Conformidade:** Dados sensíveis nunca armazenados em texto claro; .env.example higienizado

### 5. Rastreabilidade IVAD
- **Gap:** Item 3 [ALTA]
- **Fonte:** AGENTS.md:26, SPEC.md - Entregas
- **Decisão:** Adotar secret-provider do Core; higienizar .env.example
- **Conformidade:** AGENTS.md:26 (segredos nunca em .env versionado)

### 6. Evidências
- .env.example atualizado com somente nomes de variáveis (sem valores)
- CriptografiaProvider importado em módulos que manipulam dados sensíveis
- Nenhum segredo em .env versionado ou código-fonte
- Build aprovado após higienização