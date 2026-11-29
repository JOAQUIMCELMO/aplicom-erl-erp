import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/errors.js';
import {
  renderizar, validarEntrada,
} from '../../src/domain/templates.js';

describe('ERLy — templates versionados com variáveis explícitas', () => {
  it('rejeita variável usada sem declaração', () => {
    expect(() => validarEntrada({
      code: 'SAUDACAO', version: 1, body: 'Olá, {{nome}}!', variables: [],
    })).toThrow(AppError);
  });

  it('rejeita texto com segredo', () => {
    expect(() => validarEntrada({
      code: 'SEGREDO', version: 1, body: 'Use api_key: abc123', variables: [],
    })).toThrow(AppError);
  });

  it('renderiza somente com as variáveis declaradas', () => {
    const template = {
      id: 't1', code: 'SAUDACAO', version: 2, body: 'Olá, {{nome}}!',
      variables: ['nome'], status: 'aprovado',
    };
    expect(renderizar(template, { nome: 'Maria' })).toBe('Olá, Maria!');
    expect(() => renderizar(template, { outro: 'Maria' })).toThrow(AppError);
  });
});
