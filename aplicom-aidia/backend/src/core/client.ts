import { capacidadeExecutavel, type ExecuteResponse } from '@aplicom/base';
import { config } from '../config.js';
import { AppError } from '../errors.js';

/** Único caminho da AIDIA até uma capacidade executável: `email.send`. */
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
    throw new AppError('CONNECTOR_UNAVAILABLE', 'Não foi possível autenticar no APLICOM Core.');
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

export interface AvisoResultado {
  resposta: ExecuteResponse;
  idempotencyKey: string;
}

/** Avisos determinísticos via Core; nunca é envio real de e-mail. */
export async function enviarAviso(params: {
  recipient: string;
  subject: string;
  message: string;
  idempotencyKey: string;
  traceId: string;
}): Promise<AvisoResultado> {
  if (!capacidadeExecutavel('email.send')) {
    throw new AppError(
      'CAPABILITY_NOT_PUBLISHED',
      'O aviso depende da capacidade email.send do Core.',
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
    throw new AppError('CONNECTOR_UNAVAILABLE', 'O Core não concluiu o aviso.');
  }

  const corpo = (await resposta.json()) as ExecuteResponse;
  if (
    corpo.success !== true
    || corpo.status !== 'completed'
    || corpo.error !== null
    || typeof corpo.execution_id !== 'string'
  ) {
    throw new AppError('CONNECTOR_UNAVAILABLE', 'O Core não concluiu o aviso.');
  }

  return { resposta: corpo, idempotencyKey: params.idempotencyKey };
}

/** Chamada genérica ao único caminho de execução do Core. Sem segredo local. */
export async function executarCapacidade(params: {
  capability: string;
  parameters: Record<string, unknown>;
  idempotencyKey: string;
  traceId: string;
}): Promise<ExecuteResponse> {
  if (!capacidadeExecutavel(params.capability)) {
    throw new AppError(
      'CAPABILITY_NOT_PUBLISHED',
      'A capacidade solicitada não está publicada no Core.',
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
      capability: params.capability,
      application_id: config.appCode,
      parameters: params.parameters,
    }),
  });
  if (!resposta.ok) {
    throw new AppError('CONNECTOR_UNAVAILABLE', 'O Core não concluiu a execução.');
  }

  const corpo = (await resposta.json()) as ExecuteResponse;
  if (
    corpo.success !== true
    || corpo.status !== 'completed'
    || corpo.error !== null
    || typeof corpo.execution_id !== 'string'
  ) {
    throw new AppError('CONNECTOR_UNAVAILABLE', 'O Core não concluiu a execução.');
  }
  return corpo;
}

export function capacidadePublicada(codigo: string): boolean {
  return capacidadeExecutavel(codigo);
}

export function limparCacheToken(): void {
  tokenCache = null;
}
