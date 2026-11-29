import { validarParametros as validarNoMotor } from '@aplicom/base';
import { AppError } from '../../shared/errors.js';

/** A07/UM-019: o Core valida os parâmetros antes de chamar qualquer conector. */
export function validarParametros(
  schema: Record<string, unknown>,
  parameters: Record<string, unknown>,
): void {
  const resultado = validarNoMotor(schema, parameters);
  if (resultado.valido) return;

  // Schema inválido é erro de configuração do catálogo, nunca do chamador.
  if (resultado.erros.some((erro) => erro.regra === 'schema_invalido')) {
    throw new AppError('INTERNAL_ERROR', {
      message: 'O schema da capacidade é inválido.',
    });
  }

  throw new AppError('INVALID_PARAMETERS', {
    details: { erros: resultado.erros },
  });
}
