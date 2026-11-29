import { TRACE_ID_PATTERN } from '@aplicom/base';
import { AppError } from './errors.js';

/**
 * Origem única da validação de trace_id: corpo, cabeçalho e middleware.
 * Ausência é permitida (o Core gera um UUIDv7); valor inválido é rejeitado.
 */
export function validarTraceId(valor: unknown): string | null {
  if (valor === undefined || valor === null || valor === '') return null;
  if (typeof valor !== 'string' || !TRACE_ID_PATTERN.test(valor)) {
    throw new AppError('INVALID_REQUEST', {
      message:
        'Trace-Id inválido (1 a 128 caracteres: letras, dígitos, ponto, hífen ou sublinhado).',
    });
  }
  return valor;
}
