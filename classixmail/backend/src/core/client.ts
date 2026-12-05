import { config } from '../config.js';
import { AppError } from '../errors.js';
import type { ClassixmailAuth } from '../auth/token.js';

export interface ExecucaoCore {
  execution_id: string;
  trace_id: string;
  status: string;
  data?: Record<string, unknown>;
  quota?: { included: number; used: number; remaining: number };
}

/**
 * Único caminho do CLASSIXMAIL até uma capacidade universal. O token de máquina
 * é obtido no Core com client_credentials; nenhuma chave de fornecedor chega ao
 * CLASSIXMAIL e nenhuma URL de provedor é conhecida aqui.
 *
 * O CLASSIXMAIL não envia e-mail. Esta credencial executa `email.inbox_sync`
 * em `/api/v1/services/execute`; a decisão de publicar a capacidade é do
 * Core/PDP, e uma capacidade `draft` devolve `CAPABILITY_NOT_PUBLISHED`.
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

function idempotencyKey(escopo: string): string {
  const base = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `cm-${escopo}-${base}`.slice(0, 128).padEnd(16, '0');
}

function erroCore(status: number, corpo: unknown): AppError {
  const erro = (corpo as { error?: { code?: string; message?: string } })?.error;
  const code = erro?.code;
  if (code === 'CAPABILITY_NOT_PUBLISHED' || code === 'CONNECTOR_INACTIVE' || code === 'NOT_ENTITLED') {
    return new AppError('CAPABILITY_NOT_PUBLISHED', erro?.message, { core: erro });
  }
  if (code === 'INVALID_PARAMETERS' || code === 'INVALID_REQUEST') {
    return new AppError('INVALID_REQUEST', erro?.message, { core: erro });
  }
  if (code === 'UNAUTHORIZED' || code === 'TENANT_MISMATCH' || code === 'APP_NOT_ENABLED') {
    return new AppError('UNAUTHORIZED', erro?.message, { core: erro });
  }
  if (status >= 400 && status < 500) {
    return new AppError('INVALID_REQUEST', erro?.message, { core: erro });
  }
  return new AppError('CONNECTOR_UNAVAILABLE', erro?.message ?? 'Falha ao executar capacidade no Core.', {
    core: erro,
  });
}

async function chamarCore<T>(
  caminho: string,
  token: string,
  body: Record<string, unknown>,
  method: 'POST' = 'POST',
): Promise<T> {
  const resposta = await fetch(`${config.coreUrl}${caminho}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'idempotency-key': idempotencyKey('core'),
    },
    body: JSON.stringify(body),
  });
  const texto = await resposta.text();
  let corpo: unknown = null;
  try {
    corpo = texto ? JSON.parse(texto) : null;
  } catch {
    corpo = { bruto: texto.slice(0, 300) };
  }
  if (!resposta.ok) throw erroCore(resposta.status, corpo);
  return corpo as T;
}

export async function provisionarSegredoImap(
  auth: ClassixmailAuth,
  password: string,
): Promise<string> {
  const resposta = await chamarCore<{ secret_ref: string }>(
    '/api/v1/connectors/email-accounts/secret',
    auth.token,
    { password },
  );
  if (typeof resposta.secret_ref !== 'string' || !resposta.secret_ref) {
    throw new AppError('CONNECTOR_UNAVAILABLE', 'O Core não devolveu a referência do segredo.');
  }
  return resposta.secret_ref;
}

export interface SyncImapInput {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  secretRef: string;
  mailbox: string;
  startUid: number;
  limit: number;
}

export async function sincronizarImapNoCore(
  input: SyncImapInput,
): Promise<ExecucaoCore> {
  const token = await tokenDaMaquina();
  return chamarCore<ExecucaoCore>(
    '/api/v1/services/execute',
    token,
    {
      capability: 'email.inbox_sync',
      parameters: {
        host: input.host,
        port: input.port,
        secure: input.secure,
        username: input.username,
        secretRef: input.secretRef,
        mailbox: input.mailbox,
        startUid: input.startUid,
        limit: input.limit,
      },
    },
  );
}

/** Invalidado em testes para evitar token em cache entre suítes. */
export function limparCacheToken(): void {
  tokenCache = null;
}
