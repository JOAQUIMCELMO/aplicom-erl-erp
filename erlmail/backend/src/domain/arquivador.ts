import { createHash } from 'node:crypto';
import {
  and, asc, desc, eq, gte, ilike, inArray, lte, or, sql,
} from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { TenantDb } from '../db/client.js';
import {
  archivedMessages, attachments, classifications, emailAccountViewers,
  emailAccounts, messageAnnotations,
} from '../db/schema.js';
import { AppError } from '../errors.js';

export const ETIQUETA_MAX = 24;
export const ETIQUETA_DIVERSOS = 'Diversos';

const ETIQUETA_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u;
const PROVIDER_PATTERN = /^[a-z][a-z0-9_-]{1,31}$/;

export type RegrasClassificacao = {
  remetentes?: string[];
  dominios?: string[];
  assuntos?: string[];
  palavras?: string[];
};

export interface MensagemParaClassificar {
  fromAddress: string;
  subject: string;
  bodyText?: string | null;
}

export interface AnexoArquivavel {
  filename: string;
  contentType: string;
  content: Buffer;
}

export interface MensagemArquivavel {
  externalMessageId: string;
  raw: Buffer;
  subject?: string;
  fromAddress?: string;
  fromName?: string | null;
  toAddresses?: string[];
  ccAddresses?: string[];
  sentAt?: Date | null;
  receivedAt?: Date | null;
  bodyText?: string | null;
  bodyHtml?: string | null;
  headers?: Record<string, string>;
  anexos?: AnexoArquivavel[];
}

export interface FiltrosMensagens {
  accountId?: string;
  provider?: string;
  etiqueta?: string;
  de?: Date;
  ate?: Date;
  texto?: string;
  limite?: number;
  deslocamento?: number;
}

/**
 * Campos apresentáveis da mensagem. O conteúdo bruto (.eml) só sai pela rota
 * dedicada, para que a listagem não carregue anexos e corpos originais.
 */
const colunasMensagem = {
  id: archivedMessages.id,
  tenantId: archivedMessages.tenantId,
  accountId: archivedMessages.accountId,
  provider: archivedMessages.provider,
  providerDisplayName: archivedMessages.providerDisplayName,
  externalMessageId: archivedMessages.externalMessageId,
  rawSha256: archivedMessages.rawSha256,
  subject: archivedMessages.subject,
  fromAddress: archivedMessages.fromAddress,
  fromName: archivedMessages.fromName,
  toAddresses: archivedMessages.toAddresses,
  ccAddresses: archivedMessages.ccAddresses,
  sentAt: archivedMessages.sentAt,
  receivedAt: archivedMessages.receivedAt,
  bodyText: archivedMessages.bodyText,
  bodyHtml: archivedMessages.bodyHtml,
  headers: archivedMessages.headers,
  hasAttachments: archivedMessages.hasAttachments,
  attachmentCount: archivedMessages.attachmentCount,
  createdAt: archivedMessages.createdAt,
};

function sha256(valor: Buffer | string): string {
  return createHash('sha256').update(valor).digest('hex');
}

/** Nome curto, social e editável. Aceita acentos, mas não símbolos de controle. */
export function normalizarEtiqueta(valor: string): string {
  const limpo = valor.trim().replace(/\s+/g, ' ');
  if (limpo.length < 2 || limpo.length > ETIQUETA_MAX) {
    throw new AppError(
      'INVALID_REQUEST',
      `A etiqueta deve ter entre 2 e ${ETIQUETA_MAX} caracteres.`,
    );
  }
  if (!ETIQUETA_PATTERN.test(limpo)) {
    throw new AppError(
      'INVALID_REQUEST',
      'A etiqueta aceita apenas letras, números, espaço, hífen e sublinhado.',
    );
  }
  return limpo;
}

export function normalizarProvider(valor: string): string {
  const limpo = valor.trim().toLowerCase();
  if (!PROVIDER_PATTERN.test(limpo)) {
    throw new AppError('INVALID_REQUEST', 'Provedor de e-mail inválido.');
  }
  return limpo;
}

function normalizarRegras(regras: RegrasClassificacao): RegrasClassificacao {
  const limpar = (lista: string[] | undefined): string[] => (lista ?? [])
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0)
    .slice(0, 100);
  return {
    remetentes: limpar(regras.remetentes),
    dominios: limpar(regras.dominios),
    assuntos: limpar(regras.assuntos),
    palavras: limpar(regras.palavras),
  };
}

/** Regra determinística: primeiro cadastro ativo que casar vence. */
export function correspondeRegras(
  regras: RegrasClassificacao,
  mensagem: MensagemParaClassificar,
): boolean {
  const remetente = mensagem.fromAddress.trim().toLowerCase();
  const dominio = remetente.includes('@')
    ? remetente.slice(remetente.lastIndexOf('@') + 1)
    : '';
  const assunto = mensagem.subject.toLowerCase();
  const corpo = (mensagem.bodyText ?? '').toLowerCase();

  if (regras.remetentes?.includes(remetente)) return true;
  if (dominio && regras.dominios?.includes(dominio)) return true;
  if (regras.assuntos?.some((termo) => assunto.includes(termo))) return true;
  if (regras.palavras?.some((termo) => assunto.includes(termo) || corpo.includes(termo))) {
    return true;
  }
  return false;
}

function mesmoNome(curto: string) {
  return eq(sql`lower(${classifications.nomeCurto})`, curto.toLowerCase());
}

async function buscarClassificacaoPorNome(
  tx: TenantDb,
  tenantId: string,
  nomeCurto: string,
) {
  const [registro] = await tx
    .select()
    .from(classifications)
    .where(and(
      eq(classifications.tenantId, tenantId),
      mesmoNome(nomeCurto),
    ))
    .limit(1);
  return registro ?? null;
}

async function garantirDiversos(tx: TenantDb, tenantId: string) {
  const existente = await buscarClassificacaoPorNome(tx, tenantId, ETIQUETA_DIVERSOS);
  if (existente) return existente;

  const [criada] = await tx.insert(classifications).values({
    id: uuidv7(),
    tenantId,
    tipo: 'diversos',
    nomeCurto: ETIQUETA_DIVERSOS,
    nomeExibicao: ETIQUETA_DIVERSOS,
    regras: {},
  }).onConflictDoNothing().returning();
  if (criada) return criada;

  const recuperada = await buscarClassificacaoPorNome(tx, tenantId, ETIQUETA_DIVERSOS);
  if (!recuperada) throw new AppError('INTERNAL_ERROR');
  return recuperada;
}

export async function classificarMensagem(
  tx: TenantDb,
  tenantId: string,
  mensagem: MensagemParaClassificar,
) {
  const diversos = await garantirDiversos(tx, tenantId);
  const candidatas = await tx
    .select()
    .from(classifications)
    .where(and(
      eq(classifications.tenantId, tenantId),
      eq(classifications.ativo, true),
    ))
    .orderBy(asc(classifications.createdAt));

  for (const candidata of candidatas) {
    if (candidata.id === diversos.id) continue;
    if (correspondeRegras(candidata.regras as RegrasClassificacao, mensagem)) {
      return candidata;
    }
  }
  return diversos;
}

export interface ContaInput {
  provider: string;
  providerDisplayName: string;
  externalAccountRef: string;
  secretRef: string;
  ownerUserId: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  imapUsername: string;
  mailbox: string;
}

export async function criarConta(
  tx: TenantDb,
  tenantId: string,
  input: ContaInput,
) {
  const provider = normalizarProvider(input.provider);
  const externalAccountRef = input.externalAccountRef.trim();
  const [existente] = await tx
    .select({ id: emailAccounts.id })
    .from(emailAccounts)
    .where(and(
      eq(emailAccounts.tenantId, tenantId),
      eq(emailAccounts.provider, provider),
      eq(emailAccounts.externalAccountRef, externalAccountRef),
    ))
    .limit(1);
  if (existente) {
    throw new AppError('INVALID_REQUEST', 'Conta já cadastrada neste tenant.');
  }

  const [conta] = await tx.insert(emailAccounts).values({
    id: uuidv7(),
    tenantId,
    provider,
    providerDisplayName: input.providerDisplayName.trim(),
    externalAccountRef,
    secretRef: input.secretRef.trim(),
    ownerUserId: input.ownerUserId,
    imapHost: input.imapHost.trim(),
    imapPort: input.imapPort,
    imapSecure: input.imapSecure,
    imapUsername: input.imapUsername.trim(),
    mailbox: input.mailbox.trim().toUpperCase() === 'INBOX'
      ? 'INBOX'
      : input.mailbox.trim(),
  }).returning();
  return conta;
}

/** Visibilidade do acervo: dono da conta ou usuário autorizado pelo dono. */
export async function listarContas(
  tx: TenantDb,
  tenantId: string,
  userId: string,
) {
  const autorizadas = await tx
    .select({ accountId: emailAccountViewers.accountId })
    .from(emailAccountViewers)
    .where(and(
      eq(emailAccountViewers.tenantId, tenantId),
      eq(emailAccountViewers.userId, userId),
    ));
  return tx
    .select({
      id: emailAccounts.id,
      tenantId: emailAccounts.tenantId,
      ownerUserId: emailAccounts.ownerUserId,
      provider: emailAccounts.provider,
      providerDisplayName: emailAccounts.providerDisplayName,
      externalAccountRef: emailAccounts.externalAccountRef,
      imapHost: emailAccounts.imapHost,
      imapPort: emailAccounts.imapPort,
      imapSecure: emailAccounts.imapSecure,
      imapUsername: emailAccounts.imapUsername,
      mailbox: emailAccounts.mailbox,
      status: emailAccounts.status,
      lastSyncCursor: emailAccounts.lastSyncCursor,
      lastSyncedAt: emailAccounts.lastSyncedAt,
      createdAt: emailAccounts.createdAt,
      updatedAt: emailAccounts.updatedAt,
    })
    .from(emailAccounts)
    .where(and(
      eq(emailAccounts.tenantId, tenantId),
      or(
        eq(emailAccounts.ownerUserId, userId),
        inArray(
          emailAccounts.id,
          autorizadas.map((item) => item.accountId),
        ),
      ),
    ))
    .orderBy(desc(emailAccounts.createdAt));
}

/** Só o dono lê a caixa e grava cópias. Viewer nunca chega aqui. */
export async function garantirDono(
  tx: TenantDb,
  tenantId: string,
  accountId: string,
  userId: string,
) {
  const [conta] = await tx
    .select()
    .from(emailAccounts)
    .where(and(
      eq(emailAccounts.tenantId, tenantId),
      eq(emailAccounts.id, accountId),
      eq(emailAccounts.ownerUserId, userId),
    ))
    .limit(1);
  if (!conta) {
    throw new AppError('NOT_ENTITLED', 'Somente o dono da conta pode sincronizar ou autorizar usuários.');
  }
  return conta;
}

/** Atualiza o cursor IMAP (uidValidity:lastUid) somente após gravar o lote. */
export async function atualizarCursorConta(
  tx: TenantDb,
  tenantId: string,
  accountId: string,
  userId: string,
  cursor: string,
) {
  await garantirDono(tx, tenantId, accountId, userId);
  const [conta] = await tx.update(emailAccounts).set({
    lastSyncCursor: cursor,
    lastSyncedAt: new Date(),
    updatedAt: new Date(),
  }).where(and(
    eq(emailAccounts.tenantId, tenantId),
    eq(emailAccounts.id, accountId),
  )).returning();
  if (!conta) throw new AppError('NOT_FOUND', 'Conta de e-mail não encontrada.');
  return conta;
}

export async function listarViewers(
  tx: TenantDb,
  tenantId: string,
  accountId: string,
  userId: string,
) {
  await garantirDono(tx, tenantId, accountId, userId);
  return tx
    .select({
      userId: emailAccountViewers.userId,
      grantedBy: emailAccountViewers.grantedBy,
      createdAt: emailAccountViewers.createdAt,
    })
    .from(emailAccountViewers)
    .where(and(
      eq(emailAccountViewers.tenantId, tenantId),
      eq(emailAccountViewers.accountId, accountId),
    ))
    .orderBy(asc(emailAccountViewers.createdAt));
}

export async function adicionarViewer(
  tx: TenantDb,
  tenantId: string,
  accountId: string,
  userId: string,
  viewerUserId: string,
) {
  await garantirDono(tx, tenantId, accountId, userId);
  if (viewerUserId === userId) {
    throw new AppError('INVALID_REQUEST', 'O dono já possui acesso à conta.');
  }
  const [viewer] = await tx.insert(emailAccountViewers).values({
    id: uuidv7(),
    tenantId,
    accountId,
    userId: viewerUserId,
    grantedBy: userId,
  }).onConflictDoNothing().returning();
  if (!viewer) throw new AppError('INVALID_REQUEST', 'Usuário já autorizado.');
  return viewer;
}

export async function removerViewer(
  tx: TenantDb,
  tenantId: string,
  accountId: string,
  userId: string,
  viewerUserId: string,
) {
  await garantirDono(tx, tenantId, accountId, userId);
  const [removido] = await tx.delete(emailAccountViewers).where(and(
    eq(emailAccountViewers.tenantId, tenantId),
    eq(emailAccountViewers.accountId, accountId),
    eq(emailAccountViewers.userId, viewerUserId),
  )).returning();
  if (!removido) throw new AppError('NOT_FOUND', 'Usuário autorizado não encontrado.');
  return removido;
}

export async function criarClassificacao(
  tx: TenantDb,
  tenantId: string,
  input: {
    tipo: 'fabrica' | 'pessoa' | 'diversos';
    nomeCurto: string;
    nomeExibicao?: string;
    regras?: RegrasClassificacao;
    ativo?: boolean;
  },
) {
  const nomeCurto = normalizarEtiqueta(input.nomeCurto);
  const existente = await buscarClassificacaoPorNome(tx, tenantId, nomeCurto);
  if (existente) {
    throw new AppError('INVALID_REQUEST', 'Etiqueta já cadastrada neste tenant.');
  }
  if (
    input.tipo === 'diversos'
    && nomeCurto.toLowerCase() !== ETIQUETA_DIVERSOS.toLowerCase()
  ) {
    throw new AppError(
      'INVALID_REQUEST',
      'O tipo Diversos é reservado para a etiqueta de mesmo nome.',
    );
  }

  const [classificacao] = await tx.insert(classifications).values({
    id: uuidv7(),
    tenantId,
    tipo: input.tipo,
    nomeCurto,
    nomeExibicao: (input.nomeExibicao ?? nomeCurto).trim(),
    regras: normalizarRegras(input.regras ?? {}),
    ativo: input.ativo ?? true,
  }).returning();
  return classificacao;
}

export async function atualizarClassificacao(
  tx: TenantDb,
  tenantId: string,
  id: string,
  input: {
    tipo?: 'fabrica' | 'pessoa' | 'diversos';
    nomeCurto?: string;
    nomeExibicao?: string;
    regras?: RegrasClassificacao;
    ativo?: boolean;
  },
) {
  const [atual] = await tx
    .select()
    .from(classifications)
    .where(and(
      eq(classifications.tenantId, tenantId),
      eq(classifications.id, id),
    ))
    .limit(1);
  if (!atual) throw new AppError('NOT_FOUND', 'Etiqueta não encontrada.');

  const nomeCurto = input.nomeCurto
    ? normalizarEtiqueta(input.nomeCurto)
    : atual.nomeCurto;
  const tipo = input.tipo ?? (atual.tipo as 'fabrica' | 'pessoa' | 'diversos');

  if (
    atual.tipo === 'diversos'
    && (
      (input.tipo !== undefined && input.tipo !== 'diversos')
      || (input.nomeCurto !== undefined
        && nomeCurto.toLowerCase() !== ETIQUETA_DIVERSOS.toLowerCase())
    )
  ) {
    throw new AppError(
      'INVALID_REQUEST',
      'A etiqueta Diversos é reservada como fallback do tenant.',
    );
  }
  if (input.tipo === 'diversos' && nomeCurto.toLowerCase() !== ETIQUETA_DIVERSOS.toLowerCase()) {
    throw new AppError(
      'INVALID_REQUEST',
      'O tipo Diversos é reservado para a etiqueta de mesmo nome.',
    );
  }

  if (nomeCurto !== atual.nomeCurto) {
    const conflito = await buscarClassificacaoPorNome(tx, tenantId, nomeCurto);
    if (conflito && conflito.id !== atual.id) {
      throw new AppError('INVALID_REQUEST', 'Etiqueta já cadastrada neste tenant.');
    }
  }

  const [atualizada] = await tx.update(classifications).set({
    tipo,
    nomeCurto,
    nomeExibicao: (input.nomeExibicao ?? atual.nomeExibicao).trim(),
    regras: input.regras
      ? normalizarRegras(input.regras)
      : atual.regras as RegrasClassificacao,
    ativo: input.ativo ?? atual.ativo,
    updatedAt: new Date(),
  }).where(and(
    eq(classifications.tenantId, tenantId),
    eq(classifications.id, atual.id),
  )).returning();

  // A etiqueta é social e editável. Renomear a classe atualiza as mensagens
  // classificadas automaticamente, mas nunca sobrescreve ajuste manual.
  if (nomeCurto !== atual.nomeCurto) {
    await tx.update(messageAnnotations).set({
      etiqueta: nomeCurto,
      updatedAt: new Date(),
    }).where(and(
      eq(messageAnnotations.tenantId, tenantId),
      eq(messageAnnotations.classificationId, atual.id),
      eq(messageAnnotations.etiquetaManual, false),
    ));
  }

  return atualizada;
}

export async function listarClassificacoes(tx: TenantDb, tenantId: string) {
  await garantirDiversos(tx, tenantId);
  return tx
    .select()
    .from(classifications)
    .where(eq(classifications.tenantId, tenantId))
    .orderBy(asc(classifications.tipo), asc(classifications.nomeCurto));
}

export async function registrarMensagem(
  tx: TenantDb,
  tenantId: string,
  accountId: string,
  mensagem: MensagemArquivavel,
) {
  const [conta] = await tx
    .select()
    .from(emailAccounts)
    .where(and(
      eq(emailAccounts.tenantId, tenantId),
      eq(emailAccounts.id, accountId),
      eq(emailAccounts.status, 'active'),
    ))
    .limit(1);
  if (!conta) throw new AppError('NOT_FOUND', 'Conta de e-mail ativa não encontrada.');

  const raw = Buffer.isBuffer(mensagem.raw) ? mensagem.raw : Buffer.from(mensagem.raw);
  const hash = sha256(raw);
  const anexos = mensagem.anexos ?? [];
  const classificacao = await classificarMensagem(tx, tenantId, {
    fromAddress: mensagem.fromAddress ?? '',
    subject: mensagem.subject ?? '',
    bodyText: mensagem.bodyText ?? null,
  });

  const [inserida] = await tx.insert(archivedMessages).values({
    id: uuidv7(),
    tenantId,
    accountId: conta.id,
    provider: conta.provider,
    providerDisplayName: conta.providerDisplayName,
    externalMessageId: mensagem.externalMessageId,
    rawMessage: raw,
    rawSha256: hash,
    subject: mensagem.subject ?? '',
    fromAddress: mensagem.fromAddress ?? '',
    fromName: mensagem.fromName ?? null,
    toAddresses: mensagem.toAddresses ?? [],
    ccAddresses: mensagem.ccAddresses ?? [],
    sentAt: mensagem.sentAt ?? null,
    receivedAt: mensagem.receivedAt ?? null,
    bodyText: mensagem.bodyText ?? null,
    bodyHtml: mensagem.bodyHtml ?? null,
    headers: mensagem.headers ?? {},
    hasAttachments: anexos.length > 0,
    attachmentCount: anexos.length,
  }).onConflictDoNothing().returning();

  if (!inserida) {
    const [existente] = await tx
      .select()
      .from(archivedMessages)
      .where(and(
        eq(archivedMessages.tenantId, tenantId),
        eq(archivedMessages.accountId, conta.id),
        eq(archivedMessages.externalMessageId, mensagem.externalMessageId),
      ))
      .limit(1);
    if (!existente) throw new AppError('INTERNAL_ERROR');
    const [anotacao] = await tx
      .select()
      .from(messageAnnotations)
      .where(and(
        eq(messageAnnotations.tenantId, tenantId),
        eq(messageAnnotations.messageId, existente.id),
      ))
      .limit(1);
    return { criada: false, mensagem: existente, anotacao };
  }

  for (const anexo of anexos) {
    await tx.insert(attachments).values({
      id: uuidv7(),
      tenantId,
      messageId: inserida.id,
      filename: anexo.filename,
      contentType: anexo.contentType,
      sizeBytes: anexo.content.length,
      sha256: sha256(anexo.content),
      content: anexo.content,
    });
  }

  const [anotacao] = await tx.insert(messageAnnotations).values({
    id: uuidv7(),
    tenantId,
    messageId: inserida.id,
    classificationId: classificacao.id,
    etiqueta: classificacao.nomeCurto,
  }).returning();

  return { criada: true, mensagem: inserida, anotacao };
}

/** Contas que o usuário pode ler: as próprias e as autorizadas pelo dono. */
export async function contasVisiveis(
  tx: TenantDb,
  tenantId: string,
  userId: string,
): Promise<string[]> {
  const proprias = await tx
    .select({ id: emailAccounts.id })
    .from(emailAccounts)
    .where(and(
      eq(emailAccounts.tenantId, tenantId),
      eq(emailAccounts.ownerUserId, userId),
    ));
  const autorizadas = await tx
    .select({ accountId: emailAccountViewers.accountId })
    .from(emailAccountViewers)
    .where(and(
      eq(emailAccountViewers.tenantId, tenantId),
      eq(emailAccountViewers.userId, userId),
    ));
  return [...new Set([
    ...proprias.map((item) => item.id),
    ...autorizadas.map((item) => item.accountId),
  ])];
}

async function condicaoVisibilidade(
  tx: TenantDb,
  tenantId: string,
  userId: string,
) {
  const visiveis = await contasVisiveis(tx, tenantId, userId);
  if (visiveis.length === 0) return sql`false`;
  return inArray(archivedMessages.accountId, visiveis);
}

export async function listarMensagens(
  tx: TenantDb,
  tenantId: string,
  userId: string,
  filtros: FiltrosMensagens = {},
) {
  const condicoes = [
    eq(archivedMessages.tenantId, tenantId),
    await condicaoVisibilidade(tx, tenantId, userId),
  ];
  if (filtros.accountId) {
    condicoes.push(eq(archivedMessages.accountId, filtros.accountId));
  }
  if (filtros.provider) {
    condicoes.push(eq(archivedMessages.provider, normalizarProvider(filtros.provider)));
  }
  if (filtros.etiqueta) {
    condicoes.push(eq(sql`lower(${messageAnnotations.etiqueta})`, normalizarEtiqueta(filtros.etiqueta).toLowerCase()));
  }
  if (filtros.de) condicoes.push(gte(archivedMessages.createdAt, filtros.de));
  if (filtros.ate) condicoes.push(lte(archivedMessages.createdAt, filtros.ate));
  const texto = filtros.texto?.trim();
  if (texto) {
    const termo = `%${texto}%`;
    condicoes.push(or(
      ilike(archivedMessages.subject, termo),
      ilike(archivedMessages.fromAddress, termo),
      ilike(archivedMessages.bodyText, termo),
    )!);
  }

  return tx
    .select({
      mensagem: colunasMensagem,
      anotacao: messageAnnotations,
      classificacao: classifications,
    })
    .from(archivedMessages)
    .leftJoin(
      messageAnnotations,
      eq(messageAnnotations.messageId, archivedMessages.id),
    )
    .leftJoin(
      classifications,
      eq(classifications.id, messageAnnotations.classificationId),
    )
    .where(and(...condicoes))
    .orderBy(desc(archivedMessages.createdAt))
    .limit(Math.min(Math.max(filtros.limite ?? 50, 1), 200))
    .offset(Math.max(filtros.deslocamento ?? 0, 0));
}

export async function buscarMensagem(
  tx: TenantDb,
  tenantId: string,
  userId: string,
  messageId: string,
) {
  const [registro] = await tx
    .select({
      mensagem: colunasMensagem,
      anotacao: messageAnnotations,
      classificacao: classifications,
    })
    .from(archivedMessages)
    .leftJoin(
      messageAnnotations,
      eq(messageAnnotations.messageId, archivedMessages.id),
    )
    .leftJoin(
      classifications,
      eq(classifications.id, messageAnnotations.classificationId),
    )
    .where(and(
      eq(archivedMessages.tenantId, tenantId),
      eq(archivedMessages.id, messageId),
      await condicaoVisibilidade(tx, tenantId, userId),
    ))
    .limit(1);
  if (!registro) throw new AppError('NOT_FOUND', 'Mensagem arquivada não encontrada.');
  return registro;
}

export async function obterMensagemCrua(
  tx: TenantDb,
  tenantId: string,
  userId: string,
  messageId: string,
) {
  const [registro] = await tx
    .select({
      rawMessage: archivedMessages.rawMessage,
      externalMessageId: archivedMessages.externalMessageId,
    })
    .from(archivedMessages)
    .where(and(
      eq(archivedMessages.tenantId, tenantId),
      eq(archivedMessages.id, messageId),
      await condicaoVisibilidade(tx, tenantId, userId),
    ))
    .limit(1);
  if (!registro) throw new AppError('NOT_FOUND', 'Mensagem arquivada não encontrada.');
  return registro;
}

export async function listarAnexos(
  tx: TenantDb,
  tenantId: string,
  userId: string,
  messageId: string,
) {
  await buscarMensagem(tx, tenantId, userId, messageId);
  return tx
    .select({
      id: attachments.id,
      filename: attachments.filename,
      contentType: attachments.contentType,
      sizeBytes: attachments.sizeBytes,
      sha256: attachments.sha256,
      createdAt: attachments.createdAt,
    })
    .from(attachments)
    .where(and(
      eq(attachments.tenantId, tenantId),
      eq(attachments.messageId, messageId),
    ))
    .orderBy(asc(attachments.createdAt));
}

export async function obterAnexo(
  tx: TenantDb,
  tenantId: string,
  userId: string,
  messageId: string,
  attachmentId: string,
) {
  await buscarMensagem(tx, tenantId, userId, messageId);
  const [registro] = await tx
    .select()
    .from(attachments)
    .where(and(
      eq(attachments.tenantId, tenantId),
      eq(attachments.messageId, messageId),
      eq(attachments.id, attachmentId),
    ))
    .limit(1);
  if (!registro) throw new AppError('NOT_FOUND', 'Anexo não encontrado.');
  return registro;
}

export async function anotarMensagem(
  tx: TenantDb,
  tenantId: string,
  userId: string,
  messageId: string,
  input: { classificationId?: string; etiqueta?: string },
) {
  const { anotacao } = await buscarMensagem(tx, tenantId, userId, messageId);
  if (!anotacao) throw new AppError('NOT_FOUND', 'Anotação da mensagem não encontrada.');

  const etiquetaManual = input.etiqueta !== undefined;
  let etiqueta = anotacao.etiqueta;

  if (input.etiqueta !== undefined) {
    etiqueta = normalizarEtiqueta(input.etiqueta);
  }
  if (input.classificationId !== undefined) {
    const [classificacao] = await tx
      .select()
      .from(classifications)
      .where(and(
        eq(classifications.tenantId, tenantId),
        eq(classifications.id, input.classificationId),
        eq(classifications.ativo, true),
      ))
      .limit(1);
    if (!classificacao) throw new AppError('NOT_FOUND', 'Classificação não encontrada.');
    if (!etiquetaManual) etiqueta = classificacao.nomeCurto;
  }
  if (!etiquetaManual && input.classificationId === undefined) {
    throw new AppError(
      'INVALID_REQUEST',
      'Informe classificationId ou etiqueta para ajustar a mensagem.',
    );
  }

  const [atualizada] = await tx.update(messageAnnotations).set({
    classificationId: input.classificationId
      ?? (etiquetaManual ? null : anotacao.classificationId),
    etiqueta,
    etiquetaManual,
    updatedAt: new Date(),
  }).where(and(
    eq(messageAnnotations.tenantId, tenantId),
    eq(messageAnnotations.id, anotacao.id),
  )).returning();
  return atualizada;
}
