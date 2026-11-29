import { describe, expect, it, vi } from 'vitest';
import { isAppError } from '../../src/shared/errors.js';
import { validarVersaoPublicada } from '../../src/modules/execution/version.validator.js';

describe('Versão publicada do conector', () => {
  it('aceita a versão publicada no catálogo', () => {
    expect(() => validarVersaoPublicada('1.0.0', '1.0.0')).not.toThrow();
  });

  it('rejeita divergência com INTERNAL_ERROR', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      validarVersaoPublicada('9.9.9', '1.0.0');
      throw new Error('esperava rejeição');
    } catch (erro) {
      expect(isAppError(erro)).toBe(true);
      if (!isAppError(erro)) return;
      expect(erro.code).toBe('INTERNAL_ERROR');
      expect(erro.statusCode).toBe(500);
      expect(erro.retryable).toBe(false);
    } finally {
      log.mockRestore();
    }
  });
});
