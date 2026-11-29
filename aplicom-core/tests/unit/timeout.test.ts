import { describe, expect, it } from 'vitest';
import { withTimeout } from '../../src/modules/execution/timeout.js';
import { isAppError } from '../../src/shared/errors.js';

describe('withTimeout', () => {
  it('entrega o sinal e aborta a operação original ao expirar', async () => {
    let abortado = false;
    const erro = await withTimeout(
      (signal) => new Promise<string>((_, reject) => {
        signal.addEventListener('abort', () => {
          abortado = true;
          reject(new Error('operação cancelada'));
        }, { once: true });
      }),
      5,
    ).catch((e: unknown) => e);

    expect(abortado).toBe(true);
    expect(isAppError(erro)).toBe(true);
    if (!isAppError(erro)) return;
    expect(erro.code).toBe('EXECUTION_TIMEOUT');
    expect(erro.statusCode).toBe(504);
  });

  it('não aborta quando a operação termina a tempo', async () => {
    let sinal: AbortSignal | undefined;
    const resultado = await withTimeout(async (recebido) => {
      sinal = recebido;
      return 'ok';
    }, 100);

    expect(resultado).toBe('ok');
    expect(sinal?.aborted).toBe(false);
  });
});
