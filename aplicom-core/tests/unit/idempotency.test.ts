import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  hashRequest, stableStringify,
} from '../../src/modules/execution/idempotency.service.js';

describe('Idempotência', () => {
  it('serialização é estável independente da ordem das chaves', () => {
    const a = { capability: 'email.send', parameters: { b: 2, a: 1 } };
    const b = { parameters: { a: 1, b: 2 }, capability: 'email.send' };
    expect(stableStringify(a)).toBe(stableStringify(b));
    expect(hashRequest(a)).toBe(hashRequest(b));
  });

  it('usa SHA-256 de 64 caracteres sobre a serialização estável', () => {
    const valor = { capability: 'email.send', parameters: { message: 'A' } };
    const esperado = createHash('sha256')
      .update(stableStringify(valor))
      .digest('hex');
    expect(hashRequest(valor)).toBe(esperado);
    expect(hashRequest(valor)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('conteúdo diferente produz hash diferente', () => {
    const a = { capability: 'email.send', parameters: { message: 'A' } };
    const b = { capability: 'email.send', parameters: { message: 'B' } };
    expect(hashRequest(a)).not.toBe(hashRequest(b));
  });
});
