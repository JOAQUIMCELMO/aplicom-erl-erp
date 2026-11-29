import { AppError } from '../../shared/errors.js';

/**
 * D4: consulta síncrona com limite de tempo; efeito colateral vai para outbox.
 * O sinal de aborto é entregue ao conector para que operações canceláveis
 * (fetch, por exemplo) parem — o Promise.race sozinho não interrompe a promise.
 */
export async function withTimeout<T>(
  executar: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controlador = new AbortController();
  let timer: NodeJS.Timeout | undefined;

  try {
    return await Promise.race([
      executar(controlador.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const erro = new AppError('EXECUTION_TIMEOUT');
          // Decidir a corrida antes de abortar: o ouvinte do conector pode
          // rejeitar com um Error comum e mascarar o código 504.
          reject(erro);
          controlador.abort(erro);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
