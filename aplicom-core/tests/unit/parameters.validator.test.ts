import { describe, expect, it } from 'vitest';
import { isAppError } from '../../src/shared/errors.js';
import { validarParametros } from '../../src/modules/execution/parameters.validator.js';

const schema = {
  type: 'object',
  required: ['message'],
  properties: { message: { type: 'string', maxLength: 20 } },
};

describe('Validação de parâmetros pelo catálogo', () => {
  it('aceita parâmetros conforme o schema', () => {
    expect(() => validarParametros(schema, { message: 'olá' })).not.toThrow();
  });

  it('rejeita parâmetro obrigatório ausente com INVALID_PARAMETERS', () => {
    try {
      validarParametros(schema, { outro: 'x' });
      throw new Error('esperava rejeição');
    } catch (erro) {
      expect(isAppError(erro)).toBe(true);
      if (!isAppError(erro)) return;
      expect(erro.code).toBe('INVALID_PARAMETERS');
      expect(erro.statusCode).toBe(422);
      expect(erro.details).toEqual({
        erros: [{ campo: '/message', regra: 'required' }],
      });
    }
  });

  it('rejeita tipo incorreto sem devolver o valor recebido', () => {
    try {
      validarParametros(schema, { message: 42 });
      throw new Error('esperava rejeição');
    } catch (erro) {
      expect(isAppError(erro)).toBe(true);
      if (!isAppError(erro)) return;
      expect(erro.code).toBe('INVALID_PARAMETERS');
      expect(JSON.stringify(erro.details)).not.toContain('42');
    }
  });

  it('schema inválido no catálogo falha como INTERNAL_ERROR', () => {
    expect(() =>
      validarParametros({ type: 'object', required: 'message' }, {}),
    ).toThrow(/schema da capacidade/i);
  });
});
