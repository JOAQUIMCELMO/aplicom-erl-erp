import { config } from '../config.js';
import { AppError } from '../errors.js';

/**
 * Único caminho do CLASSIXMAIL até uma capacidade universal. O token de máquina
 * é obtido no Core com client_credentials; nenhuma chave de fornecedor chega ao
 * CLASSIXMAIL e nenhuma URL de provedor é conhecida aqui.
 *
 * O CLASSIXMAIL não envia e-mail. Esta credencial fica preservada para o futuro
 * cliente de `email.inbox_sync`; enquanto a capacidade não for homologada, a
 * rota de sincronização responde 403 antes de chegar aqui.
 */
let tokenCache: { valor: string; exp: number } | null = null;

export async function tokenDaMaquina(): Promise<string> {
  if (tokenCache && tokenCache.exp > Math.floor(Date.now() / 1000) + 60) {
    return tokenCache.valor;
  }

  const resposta = await fetch(`${config.coreUrl}/api/v1/auth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }),
  });
  if (!resposta.ok) {
    throw new AppError(
      'CONNECTOR_UNAVAILABLE',
      'Não foi possível autenticar no APLICOM Core.',
    );
  }
  const corpo = (await resposta.json()) as { access_token: string };
  const carga = JSON.parse(
    Buffer.from(corpo.access_token.split('.')[1] ?? '', 'base64url').toString('utf8'),
  ) as { exp?: number };
  tokenCache = {
    valor: corpo.access_token,
    exp: typeof carga.exp === 'number' ? carga.exp : 0,
  };
  return tokenCache.valor;
}

/** Invalidado em testes para evitar token em cache entre suítes. */
export function limparCacheToken(): void {
  tokenCache = null;
}
