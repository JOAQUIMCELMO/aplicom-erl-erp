import { expect } from 'vitest';
import { app } from '../../src/server/app.js';

export async function tokenDaMaquina(clientId: string, clientSecret: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/token',
    payload: {
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    },
  });
  expect(res.statusCode).toBe(200);
  return res.json().access_token as string;
}

export function execute(
  body: unknown,
  token: string,
  opts: { idempotencyKey?: string; traceId?: string } = {},
) {
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
  };
  if (opts.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey;
  if (opts.traceId) headers['x-trace-id'] = opts.traceId;

  return app.inject({
    method: 'POST',
    url: '/api/v1/services/execute',
    headers,
    payload: body as object,
  });
}
