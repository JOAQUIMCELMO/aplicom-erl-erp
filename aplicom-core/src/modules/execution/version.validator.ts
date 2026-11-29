import { versaoCoerente } from '@aplicom/base';
import { AppError } from '../../shared/errors.js';

/**
 * A08/UM-008: a versão publicada no catálogo é a autoridade. Um conector que
 * devolve outra versão indica divergência de deployment e não define a resposta.
 */
export function validarVersaoPublicada(
  recebida: string,
  publicada: string,
): void {
  if (versaoCoerente(recebida, publicada)) return;

  console.error('[aplicom] versão do conector divergente do catálogo', {
    publicada,
    recebida,
  });
  throw new AppError('INTERNAL_ERROR', {
    message: 'O conector executou uma versão diferente da publicada no catálogo.',
  });
}
