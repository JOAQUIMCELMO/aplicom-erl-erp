import { AppError } from '../../shared/errors.js';
import type { Connector } from './connector.interface.js';
import { echoConnector } from './demo/echo.connector.js';
import { imapConnector } from './imap/imap.connector.js';

const registry = new Map<string, Connector>([
  [echoConnector.code, echoConnector],
  [imapConnector.code, imapConnector],
]);

/**
 * Somente o bootstrap registra conectores. Uma vez registrado, o código é
 * imutável: nenhum módulo de aplicativo pode trocar a implementação em runtime.
 */
export function registrarConector(connector: Connector): void {
  if (registry.has(connector.code)) {
    throw new AppError('INTERNAL_ERROR', {
      message: 'Já existe um conector registrado com este código.',
    });
  }
  registry.set(connector.code, connector);
}

export function obterConector(code: string): Connector {
  const connector = registry.get(code);
  if (!connector) {
    throw new AppError('CONNECTOR_UNAVAILABLE', {
      message: 'O conector registrado não está disponível.',
    });
  }
  return connector;
}
