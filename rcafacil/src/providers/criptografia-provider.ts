// rcafacil - Provedor de criptografia usando secret-provider do Core
// Conforme AGENTS.md:26: "Segredos nunca vão para código ou .env versionado.
// A única fonte de segredo/criptografia é o `secret-provider.ts` do Core."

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