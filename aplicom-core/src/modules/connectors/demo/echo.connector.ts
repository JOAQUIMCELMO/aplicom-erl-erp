import { createHash } from 'node:crypto';
import { AppError } from '../../../shared/errors.js';
import type {
  Connector,
  ConnectorContext,
  ConnectorResult,
} from '../connector.interface.js';

/**
 * Conector demo (D16): eco determinístico, zero rede, zero fornecedor.
 * O hash depende apenas da Idempotency-Key — mesma chave, mesmo resultado.
 * O limite de message também está no inputSchema publicado; repeti-lo aqui
 * evita que um catálogo mal configurado transforme o demo em vetor de payload.
 */
const LIMITE_MESSAGE = 4096;

export const echoConnector: Connector = {
  code: 'demo_echo',

  async execute(context: ConnectorContext): Promise<ConnectorResult> {
    if (context.signal?.aborted) throw new AppError('EXECUTION_TIMEOUT');

    const message = context.parameters.message;
    if (typeof message !== 'string' || message.length === 0) {
      throw new AppError('INVALID_PARAMETERS', {
        message: 'O parâmetro "message" é obrigatório e deve ser texto.',
      });
    }
    if (message.length > LIMITE_MESSAGE) {
      throw new AppError('INVALID_PARAMETERS', {
        message: `O parâmetro "message" deve ter no máximo ${LIMITE_MESSAGE} caracteres.`,
      });
    }

    const semente = context.idempotencyKey ?? message;

    return {
      data: {
        echo: message,
        environment: 'demo',
        hash: createHash('sha256').update(semente).digest('hex'),
      },
      version: '1.0.0',
    };
  },
};
