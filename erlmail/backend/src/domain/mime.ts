import { AppError } from '../errors.js';

export interface EnderecoMime {
  nome: string | null;
  endereco: string;
}

export interface AnexoMime {
  filename: string;
  contentType: string;
  content: Buffer;
}

export interface MensagemMime {
  subject: string;
  fromAddress: string;
  fromName: string | null;
  toAddresses: string[];
  ccAddresses: string[];
  sentAt: Date | null;
  bodyText: string | null;
  bodyHtml: string | null;
  headers: Record<string, string>;
  anexos: AnexoMime[];
}

interface ParteMime {
  headers: Record<string, string>;
  body: Buffer;
}

function decodificarPalavrasCabecalho(valor: string): string {
  return valor.replace(
    /=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g,
    (_tudo, charset: string, codificacao: string, texto: string) => {
      try {
        const bytes = codificacao.toUpperCase() === 'B'
          ? Buffer.from(texto.replace(/\s+/g, ''), 'base64')
          : decodificarQuotedPrintable(texto.replace(/_/g, ' '));
        return bytes.toString(charsetNormalizado(charset));
      } catch {
        return texto;
      }
    },
  ).trim();
}

function charsetNormalizado(valor: string): BufferEncoding {
  const nome = valor.trim().toLowerCase();
  if (nome === 'utf8' || nome === 'utf-8') return 'utf8';
  if (nome === 'latin1' || nome === 'iso-8859-1' || nome === 'windows-1252') return 'latin1';
  if (nome === 'us-ascii' || nome === 'ascii') return 'ascii';
  return 'utf8';
}

function decodificarQuotedPrintable(valor: string): Buffer {
  const bytes: number[] = [];
  const limpo = valor.replace(/=\r?\n/g, '');
  for (let indice = 0; indice < limpo.length; indice += 1) {
    const atual = limpo[indice]!;
    if (atual === '=' && /^[0-9A-Fa-f]{2}$/.test(limpo.slice(indice + 1, indice + 3))) {
      bytes.push(Number.parseInt(limpo.slice(indice + 1, indice + 3), 16));
      indice += 2;
      continue;
    }
    bytes.push(atual.charCodeAt(0));
  }
  return Buffer.from(bytes);
}

function decodificarCorpo(body: Buffer, headers: Record<string, string>): Buffer {
  const codificacao = (headers['content-transfer-encoding'] ?? '').toLowerCase();
  if (codificacao === 'base64') {
    const texto = body.toString('utf8').replace(/\s+/g, '');
    return Buffer.from(texto, 'base64');
  }
  if (codificacao === 'quoted-printable') {
    return decodificarQuotedPrintable(body.toString('latin1'));
  }
  return body;
}

function parsearCabecalhos(bloco: string): Record<string, string> {
  const linhas = bloco.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const headers: Record<string, string> = {};
  let atual = '';
  for (const linha of linhas) {
    if (/^[\t ]/.test(linha) && atual) {
      headers[atual] = `${headers[atual] ?? ''} ${linha.trim()}`;
      continue;
    }
    const separador = linha.indexOf(':');
    if (separador <= 0) continue;
    atual = linha.slice(0, separador).trim().toLowerCase();
    headers[atual] = decodificarPalavrasCabecalho(linha.slice(separador + 1).trim());
  }
  return headers;
}

function separarCabecalhoCorpo(raw: Buffer): ParteMime {
  const texto = raw.toString('latin1');
  const marcador = texto.indexOf('\r\n\r\n');
  const marcadorLf = texto.indexOf('\n\n');
  let indice = -1;
  let salto = 4;
  if (marcador >= 0 && (marcadorLf < 0 || marcador < marcadorLf)) {
    indice = marcador;
    salto = 4;
  } else if (marcadorLf >= 0) {
    indice = marcadorLf;
    salto = 2;
  }
  if (indice < 0) {
    return { headers: parsearCabecalhos(texto), body: Buffer.alloc(0) };
  }
  return {
    headers: parsearCabecalhos(texto.slice(0, indice)),
    body: raw.subarray(indice + salto),
  };
}

function parametroContentType(header: string, nome: string): string | null {
  const match = header.match(new RegExp(`${nome}\\s*=\\s*("?)([^";]+)\\1`, 'i'));
  return match?.[2]?.trim() ?? null;
}

function extrairEnderecos(valor: string | undefined): EnderecoMime[] {
  if (!valor) return [];
  return valor
    .split(',')
    .map((parte) => parte.trim())
    .filter(Boolean)
    .map((parte) => {
      const comNome = parte.match(/^(?:"?([^"<]+)"?\s*)?<([^>]+)>$/);
      if (comNome) {
        return { nome: comNome[1]?.trim() || null, endereco: comNome[2]!.trim() };
      }
      return { nome: null, endereco: parte };
    });
}

function parsearData(valor: string | undefined): Date | null {
  if (!valor) return null;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

function parsearPartes(raw: Buffer): ParteMime {
  return separarCabecalhoCorpo(raw);
}

function dividirMultipart(body: Buffer, boundary: string): Buffer[] {
  const marcador = `--${boundary}`;
  const texto = body.toString('latin1');
  const partes: Buffer[] = [];
  let inicio = texto.indexOf(marcador);
  while (inicio >= 0) {
    inicio += marcador.length;
    if (texto.startsWith('--', inicio)) break;
    if (texto.startsWith('\r\n', inicio)) inicio += 2;
    else if (texto.startsWith('\n', inicio)) inicio += 1;
    const fim = texto.indexOf(`\r\n${marcador}`, inicio);
    const fimLf = texto.indexOf(`\n${marcador}`, inicio);
    let corte = -1;
    if (fim >= 0 && (fimLf < 0 || fim < fimLf)) corte = fim;
    else corte = fimLf;
    if (corte < 0) break;
    const trecho = texto.slice(inicio, corte);
    partes.push(Buffer.from(trecho, 'latin1'));
    inicio = texto.indexOf(marcador, corte + 1);
  }
  return partes;
}

function nomeArquivo(headers: Record<string, string>): string | null {
  const disposicao = headers['content-disposition'] ?? '';
  const tipo = headers['content-type'] ?? '';
  return parametroContentType(disposicao, 'filename')
    ?? parametroContentType(tipo, 'name');
}

function ehAnexo(headers: Record<string, string>): boolean {
  const disposicao = (headers['content-disposition'] ?? '').toLowerCase();
  if (disposicao.includes('attachment')) return true;
  if (disposicao.includes('inline') && nomeArquivo(headers)) return true;
  const tipo = (headers['content-type'] ?? '').toLowerCase();
  if (tipo.startsWith('text/') && !nomeArquivo(headers)) return false;
  if (tipo.startsWith('multipart/')) return false;
  return Boolean(nomeArquivo(headers));
}

function coletarParte(
  parte: ParteMime,
  saida: MensagemMime,
): void {
  const contentType = (parte.headers['content-type'] ?? 'text/plain').toLowerCase();
  const boundary = parametroContentType(parte.headers['content-type'] ?? '', 'boundary');

  if (contentType.startsWith('multipart/') && boundary) {
    for (const pedaco of dividirMultipart(parte.body, boundary)) {
      coletarParte(parsearPartes(pedaco), saida);
    }
    return;
  }

  if (ehAnexo(parte.headers)) {
    const nome = nomeArquivo(parte.headers) ?? 'anexo';
    saida.anexos.push({
      filename: decodificarPalavrasCabecalho(nome),
      contentType: (parte.headers['content-type'] ?? 'application/octet-stream').split(';')[0]!.trim(),
      content: decodificarCorpo(parte.body, parte.headers),
    });
    return;
  }

  const charset = charsetNormalizado(
    parametroContentType(parte.headers['content-type'] ?? '', 'charset') ?? 'utf-8',
  );
  const corpo = decodificarCorpo(parte.body, parte.headers).toString(charset);
  if (contentType.startsWith('text/html') && !saida.bodyHtml) {
    saida.bodyHtml = corpo;
    return;
  }
  if (contentType.startsWith('text/plain') && !saida.bodyText) {
    saida.bodyText = corpo;
  }
}

export function interpretarMime(raw: Buffer): MensagemMime {
  if (raw.length === 0) {
    throw new AppError('INVALID_REQUEST', 'Mensagem MIME vazia.');
  }
  const principal = parsearPartes(raw);
  const de = extrairEnderecos(principal.headers['from'])[0];
  const saida: MensagemMime = {
    subject: principal.headers['subject'] ?? '',
    fromAddress: de?.endereco ?? '',
    fromName: de?.nome ?? null,
    toAddresses: extrairEnderecos(principal.headers['to']).map((item) => item.endereco),
    ccAddresses: extrairEnderecos(principal.headers['cc']).map((item) => item.endereco),
    sentAt: parsearData(principal.headers['date']),
    bodyText: null,
    bodyHtml: null,
    headers: principal.headers,
    anexos: [],
  };

  coletarParte(principal, saida);
  return saida;
}
