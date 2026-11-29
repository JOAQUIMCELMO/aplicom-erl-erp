import type {
  Connector, ConnectorContext, ConnectorResult,
} from '../../src/modules/connectors/connector.interface.js';
import { AppError } from '../../src/shared/errors.js';

/**
 * Sonda da suíte: versão diferente da publicada no catálogo (A08) e espera
 * pelo sinal de aborto quando a mensagem é "demora" (M17). Nada de rede.
 */
export const versionProbeConnector: Connector = {
  code: 'demo_version_probe',

  async execute(context: ConnectorContext): Promise<ConnectorResult> {
    if (context.parameters.message === 'demora') {
      return new Promise<never>((_, reject) => {
        const sinal = context.signal;
        if (!sinal) {
          reject(new AppError('EXECUTION_TIMEOUT'));
          return;
        }
        sinal.addEventListener(
          'abort',
          () => reject(new AppError('EXECUTION_TIMEOUT')),
          { once: true },
        );
      });
    }

    if (context.signal?.aborted) throw new AppError('EXECUTION_TIMEOUT');

    return {
      data: { echo: context.parameters.message, environment: 'probe' },
      version: '9.9.9',
    };
  },
};
