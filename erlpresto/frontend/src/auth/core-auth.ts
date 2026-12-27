import { APP_ID } from '../config.js';
import { requisitar, type FetchImpl } from '../api/http.js';

interface RespostaLogin {
  access_token: string;
  token_type: string;
  expires_in: number;
  mfa_required?: boolean;
}

export interface ResultadoLogin {
  token: string;
  mfaRequerido: boolean;
}

export interface CoreAuth {
  entrar(email: string, senha: string, tenantId: string): Promise<ResultadoLogin>;
  verificarMfa(tokenPendente: string, codigo: string): Promise<string>;
  sair(token: string): Promise<void>;
}

/**
 * A pessoa é autenticada pelo APLICOM Core. O aplicativo envia somente dados
 * digitados pela pessoa e o código público do aplicativo. Nenhum segredo de
 * cliente, chave de provedor ou credencial de mensageria é conhecido aqui.
 */
export function criarCoreAuth(coreUrl: string, fetchImpl?: FetchImpl): CoreAuth {
  const comum = { baseUrl: coreUrl, fetchImpl };
  return {
    async entrar(email, senha, tenantId) {
      const resposta = await requisitar<RespostaLogin>({
        ...comum,
        path: '/api/v1/auth/login',
        method: 'POST',
        body: {
          email,
          password: senha,
          tenant_id: tenantId,
          application_id: APP_ID,
        },
      });
      return {
        token: resposta.access_token,
        mfaRequerido: resposta.mfa_required === true,
      };
    },
    async verificarMfa(tokenPendente, codigo) {
      const resposta = await requisitar<RespostaLogin>({
        ...comum,
        path: '/api/v1/auth/mfa/verify',
        method: 'POST',
        token: tokenPendente,
        body: { code: codigo },
      });
      return resposta.access_token;
    },
    async sair(token) {
      await requisitar<void>({
        ...comum,
        path: '/api/v1/auth/logout',
        method: 'POST',
        token,
      });
    },
  };
}
