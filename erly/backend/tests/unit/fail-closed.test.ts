import { capacidadeExecutavel } from '@aplicom/base';
import { describe, expect, it } from 'vitest';
import {
  CAPACIDADES_A_HOMOLOGAR, exigirHomologacao, modelosPublicados,
  situacaoDaCapacidade,
} from '../../src/core/capacidades.js';
import { AppError } from '../../src/errors.js';

describe('ERLy — gate fail-closed de capacidades', () => {
  it('nega as três capacidades da SPEC antes de qualquer chamada', () => {
    expect(CAPACIDADES_A_HOMOLOGAR).toEqual([
      'ai.completion', 'embedding.create', 'moderation.check',
    ]);
    for (const codigo of CAPACIDADES_A_HOMOLOGAR) {
      try {
        exigirHomologacao(codigo);
        throw new Error(`A capacidade ${codigo} não foi bloqueada.`);
      } catch (erro) {
        expect(erro).toBeInstanceOf(AppError);
        expect((erro as AppError).code).toBe('CAPABILITY_NOT_PUBLISHED');
        expect((erro as AppError).statusCode).toBe(403);
        expect((erro as AppError).details).toBeNull();
        expect((erro as AppError).message).not.toContain(codigo);
      }
    }
  });

  it('publica a mesma situação para todas, inclusive moderation.check sem catálogo', () => {
    for (const codigo of CAPACIDADES_A_HOMOLOGAR) {
      expect(situacaoDaCapacidade(codigo)).toBe('a_homologar');
    }
  });

  it('nega capacidade desconhecida como NOT_FOUND, sem executar', () => {
    expect(() => exigirHomologacao('outro.servico')).toThrow(AppError);
    try {
      exigirHomologacao('outro.servico');
    } catch (erro) {
      expect((erro as AppError).code).toBe('NOT_FOUND');
    }
  });

  it('não publica modelo e mantém apenas email.send executável', () => {
    expect(modelosPublicados()).toEqual([]);
    expect(capacidadeExecutavel('ai.completion')).toBe(false);
    expect(capacidadeExecutavel('embedding.create')).toBe(false);
    expect(capacidadeExecutavel('email.send')).toBe(true);
  });
});
