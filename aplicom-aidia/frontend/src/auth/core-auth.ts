export type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export interface RespostaLogin {
  accessToken: string;
  mfaRequired: boolean;
}

export interface CoreAuth {
  login(email: string, senha: string, tenantId: string): Promise<RespostaLogin>;
  verificarMfa(tokenPendente: string, codigo: string): Promise<string>;
}

interface ErroApi { error?: { code?: string; message?: string } }

async function mensagem(resposta: Response): Promise<string> {
  try {
    const corpo = (await resposta.json()) as ErroApi;
    return corpo.error?.message ?? 'Não foi possível concluir a operação.';
  } catch {
    return 'Não foi possível concluir a operação.';
  }
}

async function postJson(
  url: string,
  corpo: unknown,
  fetchImpl: FetchImpl,
  token?: string,
): Promise<Response> {
  return fetchImpl(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(corpo),
  });
}

/** A identidade é sempre do Core. A AIDIA nunca recebe nem guarda chave de modelo. */
export function criarCoreAuth(coreUrl: string, fetchImpl: FetchImpl = fetch): CoreAuth {
  return {
    async login(email, senha, tenantId) {
      const resposta = await postJson(`${coreUrl}/api/v1/auth/login`, {
        email, password: senha, tenant_id: tenantId, application_id: 'APLICOM_AIDIA',
      }, fetchImpl);
      if (!resposta.ok) throw new Error(await mensagem(resposta));
      const corpo = (await resposta.json()) as {
        access_token: string; mfa_required?: boolean;
      };
      return {
        accessToken: corpo.access_token,
        mfaRequired: corpo.mfa_required === true,
      };
    },

    async verificarMfa(tokenPendente, codigo) {
      const resposta = await postJson(
        `${coreUrl}/api/v1/auth/mfa/verify`,
        { code: codigo },
        fetchImpl,
        tokenPendente,
      );
      if (!resposta.ok) throw new Error(await mensagem(resposta));
      const corpo = (await resposta.json()) as { access_token: string };
      return corpo.access_token;
    },
  };
}
