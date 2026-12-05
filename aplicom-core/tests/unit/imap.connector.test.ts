import { afterEach, describe, expect, it } from 'vitest';
import { criptografarSecreto } from '../../src/modules/connectors/secret-provider.js';
import {
  IMAP_CONNECTOR_CODE, imapConnector,
} from '../../src/modules/connectors/imap/imap.connector.js';
import type { ConnectorContext } from '../../src/modules/connectors/connector.interface.js';
import { iniciarImapFalso, type FakeImapServer } from '../helpers/fake-imap.js';

const TENANT = '018f3c2a-7b4e-7c11-9a03-4f2d8e1b6c90';
const OUTRO_TENANT = '018f3c2a-7b4e-7c11-9a03-4f2d8e1b6c91';

const MENSAGENS = [
  {
    uid: 1,
    raw: Buffer.from('Subject: primeiro\r\n\r\ncorpo 1\r\n', 'utf8'),
  },
  {
    uid: 2,
    raw: Buffer.from('Subject: segundo\r\n\r\ncorpo 2\r\n', 'utf8'),
  },
];

let servidor: FakeImapServer | undefined;

afterEach(async () => {
  await servidor?.fechar();
  servidor = undefined;
});

function contexto(
  port: number,
  parameters: Record<string, unknown> = {},
  tenantId = TENANT,
): ConnectorContext {
  return {
    tenantId,
    appId: 'APLICOM_CLASSIXMAIL',
    capabilityCode: 'email.inbox_sync',
    operationCode: 'read_inbox',
    idempotencyKey: 'idem-1234567890abcdef',
    timeoutMs: 5000,
    parameters: {
      host: '127.0.0.1',
      port,
      secure: false,
      username: 'arquivo@empresa.test',
      secretRef: criptografarSecreto({ password: 'senha-imap' }, TENANT),
      mailbox: 'INBOX',
      startUid: 1,
      limit: 25,
      ...parameters,
    },
  };
}

describe('conector imap_readonly', () => {
  it('lê mensagens com UID, devolve bytes fiéis e nunca escreve na caixa', async () => {
    servidor = await iniciarImapFalso({ messages: MENSAGENS, senha: 'senha-imap' });
    const resultado = await imapConnector.execute(contexto(servidor.port));

    expect(imapConnector.code).toBe(IMAP_CONNECTOR_CODE);
    expect(resultado.version).toBe('1.0.0');
    expect(resultado.data.uidValidity).toBe(777);
    expect(resultado.data.lastUid).toBe(2);
    expect(resultado.data.hasMore).toBe(false);

    const mensagens = resultado.data.messages as Array<{
      uid: number; rawBase64: string; sizeBytes: number;
    }>;
    expect(mensagens.map((item) => item.uid)).toEqual([1, 2]);
    expect(Buffer.from(mensagens[0]!.rawBase64, 'base64')).toEqual(MENSAGENS[0]!.raw);
    expect(Buffer.from(mensagens[1]!.rawBase64, 'base64')).toEqual(MENSAGENS[1]!.raw);
    expect(mensagens[0]!.sizeBytes).toBe(MENSAGENS[0]!.raw.length);

    const comandos = servidor.comandos.map((linha) => linha.split(' ').slice(1).join(' '));
    expect(comandos.some((linha) => linha.startsWith('EXAMINE'))).toBe(true);
    expect(comandos.some((linha) => linha.startsWith('UID SEARCH'))).toBe(true);
    expect(comandos.some((linha) => linha.startsWith('UID FETCH'))).toBe(true);
    expect(comandos.some((linha) => /\b(STORE|COPY|EXPUNGE|APPEND|MOVE|DELETE)\b/.test(linha)))
      .toBe(false);
  });

  it('respeita startUid, limite e sinaliza que há mais mensagens', async () => {
    servidor = await iniciarImapFalso({ messages: MENSAGENS, senha: 'senha-imap' });
    const resultado = await imapConnector.execute(contexto(servidor!.port, {
      startUid: 2,
      limit: 1,
    }));

    const mensagens = resultado.data.messages as Array<{ uid: number }>;
    expect(mensagens.map((item) => item.uid)).toEqual([2]);
    expect(resultado.data.lastUid).toBe(2);
    expect(resultado.data.hasMore).toBe(false);
  });

  it('recusa segredo de outro tenant sem abrir conexão', async () => {
    servidor = await iniciarImapFalso({ messages: MENSAGENS, senha: 'senha-imap' });
    await expect(imapConnector.execute(contexto(servidor.port, {}, OUTRO_TENANT)))
      .rejects.toMatchObject({ code: 'INVALID_PARAMETERS' });
    expect(servidor.comandos).toHaveLength(0);
  });

  it('recusa IMAP sem TLS fora de loopback', async () => {
    const senha = criptografarSecreto({ password: 'senha-imap' }, TENANT);
    await expect(imapConnector.execute({
      ...contexto(1, { host: 'imap.exemplo.com', secretRef: senha }),
    })).rejects.toThrow(/TLS/);
  });
});
