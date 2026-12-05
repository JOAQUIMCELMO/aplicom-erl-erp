import net from 'node:net';
import tls from 'node:tls';
import { AppError } from '../../../shared/errors.js';

/**
 * Cliente IMAP mínimo, somente leitura. Não usa biblioteca externa e não
 * implementa envio, cópia para outras pastas nem STARTTLS: conexão direta
 * (TLS de 993 ou texto claro restrito a loopback para desenvolvimento local).
 *
 * O corpo bruto de cada mensagem é devolvido byte a byte em `raw`. Qualquer
 * interpretação de MIME acontece no aplicativo, nunca aqui.
 */
export interface ImapReadOptions {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  mailbox: string;
  /** Primeiro UID a buscar. 1 reinicia a leitura. */
  startUid: number;
  /** Quantidade máxima de mensagens nesta chamada. */
  limit: number;
  /** Tamanho máximo de uma mensagem individual. */
  maxMessageBytes: number;
  /** Tamanho máximo do lote inteiro (soma das mensagens). */
  maxBatchBytes: number;
  signal?: AbortSignal;
}

export interface ImapFetchedMessage {
  uid: number;
  raw: Buffer;
}

export interface ImapReadResult {
  uidValidity: number;
  messages: ImapFetchedMessage[];
  lastUid: number;
  hasMore: boolean;
}

const TIMEOUT_MS = 15_000;
const LOCAL_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);

function falha(mensagem: string): never {
  throw new AppError('PROVIDER_ERROR', { message: mensagem });
}

function cotar(valor: string): string {
  return `"${valor.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function ehLoopback(host: string): boolean {
  return LOCAL_HOSTS.has(host.trim().toLowerCase());
}

/**
 * Leitor com buffer próprio: linhas e literais IMAP podem chegar em pedaços
 * TCP arbitrários. Sem isso, um anexo grande quebraria a leitura de comandos.
 */
class ConexaoImap {
  private readonly socket: net.Socket;
  private buffer = Buffer.alloc(0);
  private fechado = false;
  private erro: Error | null = null;
  private readonly esperando: Array<() => void> = [];
  private readonly tag: string;

  private constructor(socket: net.Socket, private readonly opcoes: ImapReadOptions) {
    this.socket = socket;
    this.tag = 'A';
    socket.on('data', (parte: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, parte]);
      this.acordar();
    });
    socket.on('error', (erro) => {
      this.erro = erro;
      this.acordar();
    });
    socket.on('close', () => {
      this.fechado = true;
      this.acordar();
    });
  }

  static async abrir(opcoes: ImapReadOptions): Promise<ConexaoImap> {
    if (!opcoes.secure && !ehLoopback(opcoes.host)) {
      falha('IMAP sem TLS só é permitido em loopback. Use TLS na porta 993.');
    }

    const socket = opcoes.secure
      ? tls.connect({
        host: opcoes.host,
        port: opcoes.port,
        servername: opcoes.host,
        rejectUnauthorized: true,
      })
      : net.connect({ host: opcoes.host, port: opcoes.port });

    const conexao = new ConexaoImap(socket, opcoes);
    await conexao.aguardarConexao();
    return conexao;
  }

  private aguardarConexao(): Promise<void> {
    return new Promise((resolve, reject) => {
      let concluido = false;
      const finalizar = (): void => {
        clearTimeout(limite);
        this.socket.removeListener('connect', pronto);
        this.socket.removeListener('secureConnect', pronto);
        this.socket.removeListener('error', falhou);
      };
      const pronto = (): void => {
        if (concluido) return;
        concluido = true;
        finalizar();
        resolve();
      };
      const falhou = (erro: Error): void => {
        if (concluido) return;
        concluido = true;
        finalizar();
        reject(new AppError('PROVIDER_ERROR', {
          message: `Falha ao conectar ao servidor IMAP: ${erro.message}`,
        }));
      };
      const limite = setTimeout(() => {
        if (concluido) return;
        concluido = true;
        finalizar();
        this.socket.destroy();
        reject(new AppError('PROVIDER_ERROR', {
          message: 'Tempo esgotado ao conectar ao servidor IMAP.',
        }));
      }, TIMEOUT_MS);

      // Em TLS, `connect` acontece antes do handshake. Só `secureConnect`
      // prova que o certificado foi aceito; resolver em `connect` deixaria
      // um erro de certificado chegar como falha de protocolo.
      if (this.opcoes.secure) {
        this.socket.once('secureConnect', pronto);
      } else {
        this.socket.once('connect', pronto);
      }
      this.socket.once('error', falhou);

      const abortar = (): void => {
        if (concluido) return;
        concluido = true;
        finalizar();
        this.socket.destroy();
        reject(new AppError('EXECUTION_TIMEOUT'));
      };
      if (this.opcoes.signal?.aborted) abortar();
      this.opcoes.signal?.addEventListener('abort', abortar, { once: true });
    });
  }

  private acordar(): void {
    const pendentes = this.esperando.splice(0);
    for (const resolver of pendentes) resolver();
  }

  private erroAtual(): Error | null {
    return this.erro;
  }

  private async aguardarDados(): Promise<void> {
    if (this.fechado) falha('Conexão IMAP encerrada pelo servidor.');
    if (this.erro) falha(`Conexão IMAP falhou: ${this.erro.message}`);
    await new Promise<void>((resolve) => {
      this.esperando.push(resolve);
    });
    const erro = this.erroAtual();
    if (erro) falha(`Conexão IMAP falhou: ${erro.message}`);
    if (this.fechado && this.buffer.length === 0) {
      falha('Conexão IMAP encerrada pelo servidor.');
    }
  }

  private async lerLinha(): Promise<string> {
    for (;;) {
      const fim = this.buffer.indexOf('\r\n');
      if (fim >= 0) {
        const linha = this.buffer.subarray(0, fim).toString('utf8');
        this.buffer = this.buffer.subarray(fim + 2);
        return linha;
      }
      await this.aguardarDados();
    }
  }

  private async lerBytes(quantidade: number): Promise<Buffer> {
    while (this.buffer.length < quantidade) {
      await this.aguardarDados();
    }
    const bytes = this.buffer.subarray(0, quantidade);
    this.buffer = this.buffer.subarray(quantidade);
    return bytes;
  }

  async enviar(comando: string): Promise<{ linhas: string[]; literais: Buffer[] }> {
    const tag = `${this.tag}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`;
    this.socket.write(`${tag} ${comando}\r\n`);

    const linhas: string[] = [];
    const literais: Buffer[] = [];
    for (;;) {
      const linha = await this.lerLinha();
      const conclusao = linha.match(new RegExp(`^${tag} (OK|NO|BAD)\\b(.*)$`, 'i'));
      if (conclusao) {
        const estado = conclusao[1]!.toUpperCase();
        if (estado !== 'OK') {
          falha(`IMAP recusou ${comando.split(' ')[0]}: ${conclusao[2]!.trim()}`);
        }
        return { linhas, literais };
      }

      linhas.push(linha);
      const marcador = linha.match(/\{(\d+)\}$/);
      if (marcador) {
        literais.push(await this.lerBytes(Number(marcador[1])));
      }
      if (linhas.length > 100_000) falha('Resposta IMAP excessivamente longa.');
    }
  }

  fechar(): void {
    this.socket.destroy();
  }
}

/** Extrai o último literal lido de uma resposta FETCH. */
export async function lerCaixaImap(opcoes: ImapReadOptions): Promise<ImapReadResult> {
  const conexao = await ConexaoImap.abrir(opcoes);
  let uidValidity = 0;

  try {
    await conexao.enviar(`LOGIN ${cotar(opcoes.username)} ${cotar(opcoes.password)}`);

    const exame = await conexao.enviar(`EXAMINE ${cotar(opcoes.mailbox)}`);
    for (const linha of exame.linhas) {
      const validade = linha.match(/\[UIDVALIDITY (\d+)\]/i);
      if (validade) uidValidity = Number(validade[1]);
    }
    if (!Number.isSafeInteger(uidValidity) || uidValidity <= 0) {
      falha('O servidor IMAP não informou UIDVALIDITY.');
    }

    const inicio = Number.isSafeInteger(opcoes.startUid) && opcoes.startUid > 0
      ? opcoes.startUid
      : 1;
    const busca = await conexao.enviar(`UID SEARCH UID ${inicio}:*`);
    const uids: number[] = [];
    for (const linha of busca.linhas) {
      if (!/^\* SEARCH\b/i.test(linha)) continue;
      for (const parte of linha.replace(/^\* SEARCH\b/i, '').trim().split(/\s+/)) {
        if (!/^\d+$/.test(parte)) continue;
        const uid = Number(parte);
        if (Number.isSafeInteger(uid) && uid >= inicio && !uids.includes(uid)) {
          uids.push(uid);
        }
      }
    }
    uids.sort((a, b) => a - b);
    const mensagens: ImapFetchedMessage[] = [];
    let bytesAcumulados = 0;

    for (const uid of uids) {
      if (mensagens.length >= opcoes.limit) break;
      const resposta = await conexao.enviar(
        `UID FETCH ${uid} (UID BODY.PEEK[])`,
      );
      let bytes: Buffer | undefined;
      for (let indice = 0; indice < resposta.linhas.length; indice += 1) {
        const linha = resposta.linhas[indice]!;
        if (!/\{(\d+)\}$/.test(linha)) continue;
        bytes = resposta.literais[0];
        if (bytes && !/\bUID (\d+)\b/i.test(linha)) continue;
        break;
      }
      if (!bytes) {
        falha(`O servidor IMAP não devolveu a mensagem UID ${uid}.`);
      }
      if (bytes.length > opcoes.maxMessageBytes) {
        falha(`Mensagem UID ${uid} excede o limite de ${opcoes.maxMessageBytes} bytes.`);
      }
      if (
        mensagens.length > 0
        && bytesAcumulados + bytes.length > opcoes.maxBatchBytes
      ) {
        break;
      }
      mensagens.push({ uid, raw: Buffer.from(bytes) });
      bytesAcumulados += bytes.length;
    }
    await conexao.enviar('LOGOUT').catch(() => undefined);
    const lastUid = mensagens.length > 0
      ? mensagens[mensagens.length - 1]!.uid
      : (inicio > 1 ? inicio - 1 : 0);

    return {
      uidValidity,
      messages: mensagens,
      lastUid,
      hasMore: uids.length > mensagens.length,
    };
  } catch (erro) {
    conexao.fechar();
    if (erro instanceof AppError) throw erro;
    throw new AppError('PROVIDER_ERROR', {
      message: 'Falha inesperada na leitura IMAP.',
    });
  } finally {
    conexao.fechar();
  }
}
