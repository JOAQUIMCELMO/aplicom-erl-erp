import net from 'node:net';

export interface FakeImapMessage {
  uid: number;
  raw: Buffer;
}

export interface FakeImapServer {
  port: number;
  comandos: string[];
  fechar(): Promise<void>;
}

/**
 * Servidor IMAP mínimo para exercitar o cliente sem provedor externo.
 * Só implementa o subconjunto que o conector usa: cumprimenta, aceita LOGIN,
 * EXAMINE, UID SEARCH, UID FETCH com literal e LOGOUT.
 */
export async function iniciarImapFalso(input: {
  uidValidity?: number;
  messages: FakeImapMessage[];
  senha?: string;
}): Promise<FakeImapServer> {
  const comandos: string[] = [];
  const servidor = net.createServer((socket) => {
    let buffer = '';
    socket.write('* OK fake IMAP pronto\r\n');

    socket.on('data', (parte) => {
      buffer += parte.toString('utf8');
      for (;;) {
        const fim = buffer.indexOf('\r\n');
        if (fim < 0) break;
        const linha = buffer.slice(0, fim);
        buffer = buffer.slice(fim + 2);
        if (linha.length === 0) continue;
        comandos.push(linha);

        const [tag, ...resto] = linha.split(' ');
        const comando = (resto[0] ?? '').toUpperCase();

        if (comando === 'LOGIN') {
          if (input.senha !== undefined && !linha.includes(`"${input.senha}"`)) {
            socket.write(`${tag} NO [AUTHENTICATIONFAILED] senha inválida\r\n`);
          } else {
            socket.write(`${tag} OK LOGIN concluído\r\n`);
          }
          continue;
        }
        if (comando === 'EXAMINE') {
          socket.write(`* ${input.messages.length} EXISTS\r\n`);
          socket.write(`* OK [UIDVALIDITY ${input.uidValidity ?? 777}] UIDs válidos\r\n`);
          socket.write(`${tag} OK [READ-ONLY] EXAMINE concluído\r\n`);
          continue;
        }
        if (comando === 'UID' && (resto[1] ?? '').toUpperCase() === 'SEARCH') {
          const intervalo = resto.slice(3).join(' ');
          const inicio = Number((intervalo.split(':')[0] ?? '1'));
          const encontrados = input.messages
            .map((mensagem) => mensagem.uid)
            .filter((uid) => uid >= inicio);
          socket.write(`* SEARCH ${encontrados.join(' ')}\r\n`);
          socket.write(`${tag} OK SEARCH concluído\r\n`);
          continue;
        }
        if (comando === 'UID' && (resto[1] ?? '').toUpperCase() === 'FETCH') {
          const uid = Number(resto[2]);
          const mensagem = input.messages.find((item) => item.uid === uid);
          if (!mensagem) {
            socket.write(`${tag} NO mensagem inexistente\r\n`);
            continue;
          }
          const cabecalho = Buffer.from(
            `* 1 FETCH (UID ${uid} BODY[] {${mensagem.raw.length}}\r\n`,
          );
          socket.write(cabecalho);
          socket.write(mensagem.raw);
          socket.write('\r\n)\r\n');
          socket.write(`${tag} OK FETCH concluído\r\n`);
          continue;
        }
        if (comando === 'LOGOUT') {
          socket.write('* BYE até logo\r\n');
          socket.write(`${tag} OK LOGOUT concluído\r\n`);
          socket.end();
          continue;
        }

        socket.write(`${tag} BAD comando não suportado\r\n`);
      }
    });

    socket.on('error', () => undefined);
  });

  await new Promise<void>((resolve) => {
    servidor.listen(0, '127.0.0.1', resolve);
  });
  const endereco = servidor.address();
  if (!endereco || typeof endereco === 'string') {
    throw new Error('Servidor IMAP falso não obteve porta.');
  }

  return {
    port: endereco.port,
    comandos,
    async fechar() {
      await new Promise<void>((resolve) => servidor.close(() => resolve()));
    },
  };
}
