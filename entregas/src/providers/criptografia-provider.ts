// entregas - Provedor de criptografia e higienização de .env.example
// Conforme AGENTS.md:26: "Segredos nunca vão para código ou .env versionado."

import { secretProvider } from '@aplicom/core';

// Modelo de .env.example HIGINIZADO (apenas nomes de variáveis)
export const ENV_EXAMPLE_HIGIENIZADO = `
# Variáveis de ambiente - NUNCA inclua valores reais
DB_HOST=
DB_PORT=
DB_PASSWORD=
JWT_SECRET=
API_KEY_TRANSPORTADOR=
`;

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