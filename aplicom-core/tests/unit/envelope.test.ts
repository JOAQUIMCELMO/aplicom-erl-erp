import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/shared/errors.js';
import { errorEnvelope, successEnvelope } from '../../src/shared/envelope.js';

describe('Envelope', () => {
  it('sucesso sempre traz error nulo e trace_id', () => {
    const envelope = successEnvelope({
      executionId: '018f3d10-9a21-7c88-bb4e-1b2c3d4e5f60',
      capability: 'email.send',
      status: 'completed',
      traceId: 'trace-1',
      data: { echo: 'olá' },
    });
    expect(envelope.success).toBe(true);
    expect(envelope.execution_id).toBe('018f3d10-9a21-7c88-bb4e-1b2c3d4e5f60');
    expect(envelope.error).toBeNull();
    expect(envelope.trace_id).toBe('trace-1');
  });

  it('erro é normalizado em português e nunca expõe detalhes brutos', () => {
    const envelope = errorEnvelope('TENANT_MISMATCH', 'trace-2', {
      details: { origem: 'corpo' },
    });
    expect(envelope.success).toBe(false);
    expect(envelope.error.code).toBe('TENANT_MISMATCH');
    expect(envelope.error.retryable).toBe(false);
    expect(envelope.error.message).toContain('empresa');
    expect(envelope.error.details).toEqual({ origem: 'corpo' });

    const erro = new AppError('PROVIDER_ERROR');
    expect(erro.statusCode).toBe(502);
    expect(erro.retryable).toBe(true);
  });
});
