import { AppError } from '../../../shared/errors.js';
import type {
  Connector, ConnectorContext, ConnectorResult,
} from '../connector.interface.js';
import { descriptografarSecreto } from '../secret-provider.js';
import { lerCaixaImap } from './imap-reader.js';

/**
 * Conector de leitura de caixa de entrada. O Core é o único que abre o
 * ciphertext do segredo: o aplicativo envia apenas a referência v2 e recebe
 * os bytes originais das mensagens, sem conhecer a senha do provedor.
 *
 * Somente leitura: usa EXAMINE e BODY.PEEK[], nunca STORE, COPY, EXPUNGE ou
 * APPEND. O aplicativo interpreta o MIME; aqui os bytes são preservados.
 */
export const IMAP_CONNECTOR_VERSION = '1.0.0';
export const IMAP_CONNECTOR_CODE = 'imap_readonly';

const MAX_LIMIT = 100;
const MAX_MESSAGE_BYTES_DEFAULT = 8 * 1024 * 1024;
const MAX_BATCH_BYTES_DEFAULT = 24 * 1024 * 1024;

function texto(
  parameters: Record<string, unknown>,
  nome: string,
  fallback?: string,
): string {
  const valor = parameters[nome];
  if (typeof valor !== 'string' || valor.trim() === '') {
    if (fallback !== undefined) return fallback;
    throw new AppError('INVALID_PARAMETERS', {
      message: `Parâmetro ${nome} é obrigatório.`,
    });
  }
  if (valor.includes('\r') || valor.includes('\n')) {
    throw new AppError('INVALID_PARAMETERS', {
      message: `Parâmetro ${nome} contém quebra de linha.`,
    });
  }
  return valor.trim();
}

function inteiro(
  parameters: Record<string, unknown>,
  nome: string,
  minimo: number,
  maximo: number,
  fallback: number,
): number {
  const valor = parameters[nome];
  if (valor === undefined || valor === null) return fallback;
  if (!Number.isSafeInteger(valor) || (valor as number) < minimo || (valor as number) > maximo) {
    throw new AppError('INVALID_PARAMETERS', {
      message: `Parâmetro ${nome} deve ser inteiro entre ${minimo} e ${maximo}.`,
    });
  }
  return valor as number;
}

function senhaDoSegredo(context: ConnectorContext): string {
  const referencia = texto(context.parameters, 'secretRef');
  let segredo: Record<string, string>;
  try {
    segredo = descriptografarSecreto(referencia, context.tenantId);
  } catch {
    throw new AppError('INVALID_PARAMETERS', {
      message: 'Referência de segredo inválida para este tenant.',
    });
  }
  const senha = segredo.password;
  if (typeof senha !== 'string' || senha.length === 0) {
    throw new AppError('INVALID_PARAMETERS', {
      message: 'O segredo provisionado não contém a senha da conta.',
    });
  }
  return senha;
}

export const imapConnector: Connector = {
  code: IMAP_CONNECTOR_CODE,

  async execute(context: ConnectorContext): Promise<ConnectorResult> {
    const segredo = senhaDoSegredo(context);
    const seguro = context.parameters.secure;
    if (typeof seguro !== 'boolean') {
      throw new AppError('INVALID_PARAMETERS', {
        message: 'Parâmetro secure deve ser booleano.',
      });
    }

    const resultado = await lerCaixaImap({
      host: texto(context.parameters, 'host'),
      port: inteiro(context.parameters, 'port', 1, 65_535, seguro ? 993 : 143),
      secure: seguro,
      username: texto(context.parameters, 'username'),
      password: segredo,
      mailbox: texto(context.parameters, 'mailbox', 'INBOX'),
      startUid: inteiro(context.parameters, 'startUid', 0, Number.MAX_SAFE_INTEGER, 1),
      limit: inteiro(context.parameters, 'limit', 1, MAX_LIMIT, 25),
      maxMessageBytes: limiteSeguro(
        context.parameters.maxMessageBytes,
        MAX_MESSAGE_BYTES_DEFAULT,
      ),
      maxBatchBytes: limiteSeguro(
        context.parameters.maxBatchBytes,
        MAX_BATCH_BYTES_DEFAULT,
      ),
      signal: context.signal,
    });

    return {
      version: IMAP_CONNECTOR_VERSION,
      data: {
        uidValidity: resultado.uidValidity,
        lastUid: resultado.lastUid,
        hasMore: resultado.hasMore,
        messages: resultado.messages.map((mensagem) => ({
          uid: mensagem.uid,
          sizeBytes: mensagem.raw.length,
          rawBase64: mensagem.raw.toString('base64'),
        })),
      },
    };
  },
};

function limiteSeguro(valor: unknown, fallback: number): number {
  if (valor === undefined || valor === null) return fallback;
  if (
    !Number.isSafeInteger(valor)
    || (valor as number) < 1024
    || (valor as number) > 64 * 1024 * 1024
  ) {
    throw new AppError('INVALID_PARAMETERS', {
      message: 'Limite de bytes inválido.',
    });
  }
  return valor as number;
}
