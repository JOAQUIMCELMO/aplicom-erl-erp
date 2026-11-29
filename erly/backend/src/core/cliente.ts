import { capacidadeExecutavel, type ExecuteResponse } from '@aplicom/base';
import { config } from '../config.js';
import { AppError } from '../errors.js';

/** Único caminho do agente até o Core: a capacidade executável email.send. */
let tokenCache: { valor: string; expiraEm: number } | null = null;

async function tokenDaMaquina(): Promise<string> {
  if (tokenCache && tokenCache.expiraEm > Math.floor(Date.now() / 1000) + 60) {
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
    expiraEm: typeof carga.exp === 'number' ? carga.exp : 0,
  };
  return tokenCache.valor;
}

export interface RelatorioEnviado {
  resposta: ExecuteResponse;
  chaveIdempotencia: string;
}

/** Relatório de avaliação: demo determinística do Core, nunca envio real. */
export async function enviarRelatorio(params: {
  recipient: string;
  subject: string;
  message: string;
  chaveIdempotencia: string;
  traceId: string;
}): Promise<RelatorioEnviado> {
  if (!capacidadeExecutavel('email.send')) {
    throw new AppError(
      'CAPABILITY_NOT_PUBLISHED',
      'O relatório depende da capacidade email.send do Core.',
    );
  }

  const resposta = await fetch(`${config.coreUrl}/api/v1/services/execute`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${await tokenDaMaquina()}`,
      'idempotency-key': params.chaveIdempotencia,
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
    throw new AppError('CONNECTOR_UNAVAILABLE', 'O Core não concluiu o relatório.');
  }
  const corpo = (await resposta.json()) as ExecuteResponse;
  if (
    corpo.success !== true
    || corpo.status !== 'completed'
    || corpo.error !== null
    || typeof corpo.execution_id !== 'string'
  ) {
    throw new AppError('CONNECTOR_UNAVAILABLE', 'O Core não concluiu o relatório.');
  }

  return { resposta: corpo, chaveIdempotencia: params.chaveIdempotencia };
}

export function limparCacheToken(): void {
  tokenCache = null;
}
