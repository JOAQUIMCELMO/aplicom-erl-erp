import { APP_ID } from '../config.js';
import { requisitarJson, type FetchImpl } from '../api/http.js';

interface RespostaLogin {
  access_token: string;
  token_type: string;
  expires_in: number;
  mfa_required?: boolean;
}

export interface ResultadoLogin { token: string; mfaRequerido: boolean; }

export interface CoreAuth {
  entrar(email: string, senha: string, tenantId: string): Promise<ResultadoLogin>;
  verificarMfa(tokenPendente: string, codigo: string): Promise<string>;
  sair(token: string): Promise<void>;
}

/** Autenticação pelo APLICOM Core. Nenhum segredo de máquina vive aqui. */
export function criarCoreAuth(coreUrl: string, fetchImpl: FetchImpl = fetch): CoreAuth {
  const base = coreUrl.replace(/\/+$/, '');
  return {
    async entrar(email, senha, tenantId) {
      const resposta = await requisitarJson<RespostaLogin>(fetchImpl, `${base}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password: senha, tenant_id: tenantId, application_id: APP_ID }),
      });
      return { token: resposta.access_token, mfaRequerido: resposta.mfa_required === true };
    },
    async verificarMfa(tokenPendente, codigo) {
      const resposta = await requisitarJson<RespostaLogin>(fetchImpl, `${base}/api/v1/auth/mfa/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenPendente}` },
        body: JSON.stringify({ code: codigo }),
      });
      return resposta.access_token;
    },
    async sair(token) {
      await requisitarJson<void>(fetchImpl, `${base}/api/v1/auth/logout`, {
        method: 'POST', headers: { authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    },
  };
}
