import { capacidadeExecutavel } from '@aplicom/base';
import { describe, expect, it } from 'vitest';
import {
  CAPACIDADES_A_HOMOLOGAR, ehCapacidadeAHomologar, exigirHomologacao,
  listarModelosPublicados,
} from '../../src/core/capacidades.js';
import { AppError } from '../../src/errors.js';

describe('AIDIA — fail-closed de capacidades a homologar', () => {
  it('nega as três capacidades antes de qualquer chamada', () => {
    for (const codigo of CAPACIDADES_A_HOMOLOGAR) {
      expect(capacidadeExecutavel(codigo)).toBe(false);
      expect(ehCapacidadeAHomologar(codigo)).toBe(true);
      try {
        exigirHomologacao(codigo);
        throw new Error(`A capacidade ${codigo} não foi bloqueada.`);
      } catch (erro) {
        expect(erro).toBeInstanceOf(AppError);
        expect((erro as AppError).code).toBe('CAPABILITY_NOT_PUBLISHED');
        expect((erro as AppError).statusCode).toBe(403);
        expect((erro as AppError).details).toMatchObject({ capability: codigo });
      }
    }
  });

  it('não publica modelo sem homologação', () => {
    expect(listarModelosPublicados()).toEqual([]);
    expect(capacidadeExecutavel('email.send')).toBe(true);
  });
});
