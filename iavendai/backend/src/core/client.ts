import { capacidadeExecutavel, type ExecuteResponse } from '@aplicom/base';
import { config } from '../config.js';
import { AppError } from '../errors.js';

/**
 * Único caminho do APLICOM IAVENDAI até uma capacidade universal executável. O
 * token de máquina é obtido no Core com client_credentials; nenhuma chave de
 * fornecedor chega ao aplicativo. Este módulo NÃO possui chamada de emissão
 * fiscal, cobrança ou extrato: as duas primeiras estão a homologar (D17) e são
 * bloqueadas por `exigirHomologacao` antes de qualquer requisição. O extrato é
 * registrado explicitamente no backend — o Core não expõe esse endpoint.
 */
let tokenCache: { valor: string; exp: number } | null = null;

async function tokenDaMaquina(): Promise<string> {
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

export interface EnvioEmailResultado {
  execution_id: string;
  trace_id: string;
  connector_version: string | null;
}

/** A única integração executada de verdade: `email.send` no Core (demo determinística). */
export async function enviarEmail(params: {
  recipient: string;
  subject: string;
  message: string;
  idempotencyKey: string;
  traceId: string;
}): Promise<EnvioEmailResultado> {
  if (!capacidadeExecutavel('email.send')) {
    throw new AppError(
      'CAPABILITY_NOT_PUBLISHED',
      'O aviso de fechamento depende da capacidade email.send do Core.',
    );
  }

  const resposta = await fetch(`${config.coreUrl}/api/v1/services/execute`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${await tokenDaMaquina()}`,
      'idempotency-key': params.idempotencyKey,
      'x-trace-id': params.traceId,
    },
    body: JSON.stringify({
      capability: 'email.send',
      application_id: config.appCode,
      parameters: {
        recipient: params.recipient,
        subject: params.subject.slice(0, 200),
        message: params.message.slice(0, 4096),
      },
    }),
  });

  if (!resposta.ok) {
    throw new AppError(
      'CONNECTOR_UNAVAILABLE',
      'O serviço não concluiu o aviso de fechamento do período.',
    );
  }

  const corpo = (await resposta.json()) as ExecuteResponse;
  if (
    corpo.success !== true
    || corpo.status !== 'completed'
    || corpo.error !== null
    || typeof corpo.execution_id !== 'string'
  ) {
    throw new AppError(
      'CONNECTOR_UNAVAILABLE',
      'O serviço não concluiu o aviso de fechamento do período.',
    );
  }

  return {
    execution_id: corpo.execution_id,
    trace_id: corpo.trace_id,
    connector_version: corpo.connector_version,
  };
}

/** Invalidado em testes para evitar token em cache entre suítes. */
export function limparCacheToken(): void {
  tokenCache = null;
}
