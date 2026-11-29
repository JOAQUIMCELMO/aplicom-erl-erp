import { describe, expect, it } from 'vitest';
import type { ConnectorContext } from '../../src/modules/connectors/connector.interface.js';
import { echoConnector } from '../../src/modules/connectors/demo/echo.connector.js';

function contexto(message: string): ConnectorContext {
  return {
    tenantId: '018f3c2a-7b4e-7c11-9a03-4f2d8e1b6c90',
    appId: 'APLICOM_RCAFACIL',
    capabilityCode: 'email.send',
    operationCode: 'echo',
    parameters: { message },
    timeoutMs: 2000,
  };
}

describe('Conector demo — limite de message', () => {
  it('aceita exatamente 4096 caracteres', async () => {
    const message = 'a'.repeat(4096);
    const resultado = await echoConnector.execute(contexto(message));
    expect(resultado.data.echo).toBe(message);
    expect(resultado.version).toBe('1.0.0');
  });

  it('rejeita 4097 caracteres mesmo sem a validação do catálogo', async () => {
    await expect(echoConnector.execute(contexto('a'.repeat(4097))))
      .rejects.toMatchObject({ code: 'INVALID_PARAMETERS' });
  });
});
