import { describe, expect, it, vi } from 'vitest';
import { exigirCapacidadePublicada } from '../../src/core/capacidades.js';
import { AppError } from '../../src/errors.js';

vi.mock('@aplicom/base', async (importOriginal) => {
  const real = await importOriginal<typeof import('@aplicom/base')>();
  return { ...real, capacidadeExecutavel: () => false };
});

describe('capacidades clínicas', () => {
  it('falha fechado sem ler corpo, sem Core e sem execução', () => {
    try {
      exigirCapacidadePublicada('clinical.record.read');
      throw new Error('deveria ter falhado');
    } catch (erro) {
      expect(erro).toBeInstanceOf(AppError);
      const appErr = erro as AppError;
      expect(appErr.code).toBe('CAPABILITY_NOT_PUBLISHED');
      expect(appErr.details).toMatchObject({
        capability: 'clinical.record.read',
        situacao: 'nao_publicada',
      });
    }
  });
});
